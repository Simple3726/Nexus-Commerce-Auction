package com.nexus.notification.chat.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.port.out.DisputeClientPort;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.AssignedAdminSnapshot;
import com.nexus.notification.chat.application.port.out.DisputeClientPort.DisputeSnapshot;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository;
import com.nexus.notification.chat.domain.repository.ConversationRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reconciles COMPLAINT staff participants against live authoritative assignments in commerce-service.
 * Never trusts client/webhook assignment lists; idempotent and safe under duplicate or out-of-order syncs.
 */
@Service
public class ComplaintAssignmentSyncService {

    private static final Logger log = LoggerFactory.getLogger(ComplaintAssignmentSyncService.class);

    private final DisputeClientPort disputeClient;
    private final ConversationRepository conversationRepository;
    private final ConversationParticipantRepository participantRepository;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    @Autowired
    public ComplaintAssignmentSyncService(
            DisputeClientPort disputeClient,
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            TransactionTemplate transactionTemplate
    ) {
        this(disputeClient, conversationRepository, participantRepository, transactionTemplate, Clock.systemUTC());
    }

    public ComplaintAssignmentSyncService(
            DisputeClientPort disputeClient,
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            TransactionTemplate transactionTemplate,
            Clock clock
    ) {
        this.disputeClient = disputeClient;
        this.conversationRepository = conversationRepository;
        this.participantRepository = participantRepository;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public SyncResult syncDisputeAssignments(String disputeIdentifier, Long reportedAssignmentVersion) {
        if (disputeIdentifier == null || disputeIdentifier.isBlank()) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "disputeCode không được để trống");
        }
        String trimmed = disputeIdentifier.trim();
        if (trimmed.length() > 80 || trimmed.contains("/") || trimmed.contains("\\")
                || trimmed.contains("..") || trimmed.contains("%")) {
            throw new BusinessException(ChatErrorCode.CHAT_INVALID_DOMAIN_STATE, "Mã hồ sơ khiếu nại không hợp lệ");
        }
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Sync lookup must occur outside DB transactions");
        }

        // Always pull latest authoritative assignments directly from Commerce rather than trusting webhook payload.
        DisputeSnapshot authoritative = disputeClient.getDispute(trimmed);
        Set<UUID> authoritativeAdminIds = authoritative.activeAssignedAdmins().stream()
                .map(AssignedAdminSnapshot::adminId)
                .collect(Collectors.toSet());

        if (reportedAssignmentVersion != null && reportedAssignmentVersion < authoritative.assignmentVersion()) {
            log.debug("Ignoring stale sync hint version={} for dispute={}; reconciling from live Commerce version={}",
                    reportedAssignmentVersion, authoritative.disputeCode(), authoritative.assignmentVersion());
        }

        return transactionTemplate.execute(tx -> {
            Optional<Conversation> convOpt = conversationRepository.findComplaintByDisputeIdOrCode(
                    authoritative.disputeId(),
                    authoritative.disputeCode()
            );
            if (convOpt.isEmpty()) {
                return new SyncResult(
                        authoritative.disputeId(),
                        authoritative.disputeCode(),
                        authoritative.assignmentVersion(),
                        false,
                        0,
                        authoritativeAdminIds.size()
                );
            }

            Conversation conversation = convOpt.get();
            List<ConversationParticipant> participants =
                    participantRepository.findByConversationId(conversation.getConversationId());
            Instant now = clock.instant();
            int deactivated = 0;
            for (ConversationParticipant participant : participants) {
                if (!participant.isActive() || !participant.getParticipantRole().isStaffParticipant()) {
                    continue;
                }
                if (participant.getUserId().equals(conversation.getBuyerId())
                        || participant.getUserId().equals(conversation.getSellerId())) {
                    continue;
                }
                if (!authoritativeAdminIds.contains(participant.getUserId())) {
                    participant.deactivate(now);
                    participantRepository.save(participant);
                    deactivated++;
                }
            }
            return new SyncResult(
                    authoritative.disputeId(),
                    authoritative.disputeCode(),
                    authoritative.assignmentVersion(),
                    true,
                    deactivated,
                    authoritativeAdminIds.size()
            );
        });
    }

    public record SyncResult(
            UUID disputeId,
            String disputeCode,
            long assignmentVersion,
            boolean conversationExists,
            int deactivatedCount,
            int authoritativeAdminCount
    ) {
    }
}
