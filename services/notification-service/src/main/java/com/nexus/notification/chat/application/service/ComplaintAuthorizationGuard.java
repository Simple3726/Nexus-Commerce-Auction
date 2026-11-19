package com.nexus.notification.chat.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort;
import com.nexus.notification.chat.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Reusable Security Fix 2 guard for COMPLAINT access control across Phase D, E, and H.
 * Separates User ACTIVE ADMIN eligibility, Commerce ACTIVE assignment verification,
 * and local conversation participant membership without holding DB locks during HTTP calls.
 */
@Component
public class ComplaintAuthorizationGuard {

    private final UserAuthorizationClientPort userAuthorizationClient;
    private final DisputeClientPort disputeClient;

    public ComplaintAuthorizationGuard(
            UserAuthorizationClientPort userAuthorizationClient,
            DisputeClientPort disputeClient
    ) {
        this.userAuthorizationClient = userAuthorizationClient;
        this.disputeClient = disputeClient;
    }

    /**
     * Step 1 responsibility: verify whether caller currently holds ACTIVE ADMIN eligibility at user-service.
     * Note: DISPUTE_ASSIGN is NOT required for assigned dispute handlers; fails closed on outage (503).
     */
    public UserAuthorizationSnapshot verifyUserEligibleForStaffRole(UUID callerId) {
        assertNoActiveTransaction();
        if (callerId == null) {
            throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        }
        UserAuthorizationSnapshot auth = userAuthorizationClient.getUserAuthorization(callerId)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED));
        if (!auth.isEligibleActiveAdmin()) {
            throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        }
        return auth;
    }

    /**
     * Step 2 responsibility: determine whether caller is allowed to open or join a COMPLAINT conversation (API 1).
     */
    public ComplaintJoinDecision verifyAllowedToOpenOrJoinComplaint(
            UUID callerId,
            boolean callerIsAdminJwt,
            DisputeSnapshot dispute
    ) {
        if (callerId == null || dispute == null) {
            throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        }

        if (callerId.equals(dispute.buyerId())) {
            return new ComplaintJoinDecision(ChatParticipantRole.BUYER, false, null);
        }
        if (callerId.equals(dispute.sellerId())) {
            return new ComplaintJoinDecision(ChatParticipantRole.SELLER, false, null);
        }
        if (!callerIsAdminJwt) {
            throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
        }

        // Staff path: must be LIVE ACTIVE ADMIN in User Service AND actively assigned to this dispute in Commerce.
        verifyUserEligibleForStaffRole(callerId);

        AssignedAdminSnapshot assignment = dispute.findAssignedAdmin(callerId)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED));

        ChatParticipantRole staffRole = ChatParticipantRole.valueOf(assignment.assignmentRole());
        return new ComplaintJoinDecision(staffRole, true, assignment);
    }

    /**
     * Step 3 & 4 responsibility: reusable live access guard for COMPLAINT resources (API 5 and upcoming Phase E/H).
     */
    public VerifiedComplaintAccess verifyComplaintStaffAccess(
            Conversation conversation,
            UUID callerId,
            ConversationParticipant callerParticipant
    ) {
        if (conversation == null || conversation.getChannelType() != ChatChannelType.COMPLAINT) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                    "Guard chỉ áp dụng cho hội thoại COMPLAINT");
        }
        if (callerId == null || callerParticipant == null || !callerParticipant.isActive()) {
            throw new BusinessException(ChatErrorCode.CHAT_FORBIDDEN);
        }

        if (!callerParticipant.getParticipantRole().isStaffParticipant()) {
            boolean isOwner = callerId.equals(conversation.getBuyerId())
                    || callerId.equals(conversation.getSellerId());
            if (!isOwner) {
                throw new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED);
            }
            return new VerifiedComplaintAccess(callerParticipant.getParticipantRole(), null, null);
        }

        assertNoActiveTransaction();
        verifyUserEligibleForStaffRole(callerId);

        String disputeKey = resolveDisputeLookupKey(conversation);
        DisputeSnapshot dispute = disputeClient.getDispute(disputeKey);
        AssignedAdminSnapshot assignment = dispute.findAssignedAdmin(callerId)
                .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED));

        ChatParticipantRole resolvedRole = ChatParticipantRole.valueOf(assignment.assignmentRole());
        return new VerifiedComplaintAccess(resolvedRole, dispute, assignment);
    }

    /**
     * Reconciles all COMPLAINT conversations where caller currently holds an active Staff participant row.
     * Executes strictly outside DB transactions; deduplicates Commerce dispute lookups to avoid unbounded N+1.
     */
    public List<UUID> findRevokedStaffConversationIds(
            UUID callerId,
            List<Conversation> activeStaffComplaints
    ) {
        if (callerId == null || activeStaffComplaints == null || activeStaffComplaints.isEmpty()) {
            return List.of();
        }
        assertNoActiveTransaction();

        Optional<UserAuthorizationSnapshot> authOpt = userAuthorizationClient.getUserAuthorization(callerId);
        if (authOpt.isEmpty() || !authOpt.get().isEligibleActiveAdmin()) {
            return activeStaffComplaints.stream()
                    .map(Conversation::getConversationId)
                    .toList();
        }

        Map<String, DisputeSnapshot> disputeCache = new LinkedHashMap<>();
        List<UUID> revokedConversationIds = new ArrayList<>();
        for (Conversation complaint : activeStaffComplaints) {
            if (callerId.equals(complaint.getBuyerId()) || callerId.equals(complaint.getSellerId())) {
                continue;
            }
            String disputeKey = resolveDisputeLookupKey(complaint);
            DisputeSnapshot dispute = disputeCache.computeIfAbsent(disputeKey, disputeClient::getDispute);
            if (!dispute.isAssignedAdmin(callerId)) {
                revokedConversationIds.add(complaint.getConversationId());
            }
        }
        return revokedConversationIds;
    }

    private String resolveDisputeLookupKey(Conversation conversation) {
        if (conversation.getDisputeCode() != null && !conversation.getDisputeCode().isBlank()) {
            return conversation.getDisputeCode().trim();
        }
        if (conversation.getDisputeId() != null) {
            return conversation.getDisputeId().toString();
        }
        throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE,
                "Hội thoại COMPLAINT thiếu mã hồ sơ khiếu nại");
    }

    private void assertNoActiveTransaction() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException(
                    "Downstream authorization calls must execute strictly outside DB transactions"
            );
        }
    }

    public record ComplaintJoinDecision(
            ChatParticipantRole participantRole,
            boolean staffParticipant,
            AssignedAdminSnapshot assignment
    ) {
    }

    public record VerifiedComplaintAccess(
            ChatParticipantRole resolvedRole,
            DisputeSnapshot dispute,
            AssignedAdminSnapshot assignment
    ) {
    }
}
