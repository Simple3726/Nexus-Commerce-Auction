package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.AssignDisputeAdminRequest;
import com.nexus.commerce.application.dto.response.DisputeAssignmentResponse;
import com.nexus.commerce.application.port.out.UserAuthorizationClientPort;
import com.nexus.commerce.application.port.out.UserAuthorizationClientPort.UserAuthorizationSnapshot;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.client.notification.NotificationChatSyncClient;
import com.nexus.common.exception.BusinessException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;
import java.util.UUID;

/**
 * Non-transactional orchestrator enforcing strict D10 separation:
 * 1. Perform live HTTP authorization checks against user-service OUTSIDE any DB transaction/lock.
 * 2. Enter local @Transactional DisputeAssignmentService only after caller & target are verified.
 */
@Service
public class DisputeAssignmentApplicationService {

    private final UserAuthorizationClientPort userAuthorizationClientPort;
    private final DisputeAssignmentService disputeAssignmentService;
    private final NotificationChatSyncClient notificationChatSyncClient;

    public DisputeAssignmentApplicationService(
            UserAuthorizationClientPort userAuthorizationClientPort,
            DisputeAssignmentService disputeAssignmentService
    ) {
        this(userAuthorizationClientPort, disputeAssignmentService, null);
    }

    @Autowired
    public DisputeAssignmentApplicationService(
            UserAuthorizationClientPort userAuthorizationClientPort,
            DisputeAssignmentService disputeAssignmentService,
            @Nullable NotificationChatSyncClient notificationChatSyncClient
    ) {
        this.userAuthorizationClientPort = userAuthorizationClientPort;
        this.disputeAssignmentService = disputeAssignmentService;
        this.notificationChatSyncClient = notificationChatSyncClient;
    }

    public List<DisputeAssignmentResponse> listActiveAssignments(UUID callerId, String disputeIdentifier) {
        String sanitizedIdentifier = sanitizeIdentifier(disputeIdentifier);
        assertNoOpenDbTransaction();

        UserAuthorizationSnapshot actor = userAuthorizationClientPort.getUserAuthorization(callerId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN));
        if (!actor.isEligibleActiveAdmin()) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN);
        }

        return disputeAssignmentService.listActiveAssignmentsByIdentifier(sanitizedIdentifier).stream()
                .map(DisputeAssignmentResponse::fromView)
                .toList();
    }

    public DisputeAssignmentResponse assignAdmin(
            UUID callerId,
            String disputeIdentifier,
            AssignDisputeAdminRequest request
    ) {
        String sanitizedIdentifier = sanitizeIdentifier(disputeIdentifier);
        assertNoOpenDbTransaction();

        verifyCallerDisputeAssignAuthority(callerId);

        if (request == null || request.adminId() == null) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "adminId is required");
        }
        if (callerId.equals(request.adminId())) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_SELF_NOT_ALLOWED);
        }

        UserAuthorizationSnapshot target = userAuthorizationClientPort.getUserAuthorization(request.adminId())
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_INVALID_TARGET));
        if (!target.isEligibleActiveAdmin()) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_INVALID_TARGET);
        }

        var view = disputeAssignmentService.assignAdmin(
                sanitizedIdentifier,
                callerId,
                true,
                request.adminId(),
                true,
                request.assignmentRole(),
                request.reason()
        );
        syncChatAssignmentsSafely(sanitizedIdentifier);
        return DisputeAssignmentResponse.fromView(view);
    }

    public DisputeAssignmentResponse revokeAssignment(
            UUID callerId,
            String disputeIdentifier,
            UUID assignmentId,
            String reason
    ) {
        String sanitizedIdentifier = sanitizeIdentifier(disputeIdentifier);
        assertNoOpenDbTransaction();

        verifyCallerDisputeAssignAuthority(callerId);

        var view = disputeAssignmentService.revokeAssignmentById(
                sanitizedIdentifier,
                callerId,
                true,
                assignmentId,
                reason
        );
        syncChatAssignmentsSafely(sanitizedIdentifier);
        return DisputeAssignmentResponse.fromView(view);
    }

    private void syncChatAssignmentsSafely(String disputeIdentifier) {
        if (notificationChatSyncClient != null) {
            notificationChatSyncClient.notifyDisputeAssignmentsChanged(disputeIdentifier);
        }
    }

    private void verifyCallerDisputeAssignAuthority(UUID callerId) {
        if (callerId == null) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN);
        }
        UserAuthorizationSnapshot actor = userAuthorizationClientPort.getUserAuthorization(callerId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN));
        if (!actor.hasEffectiveDisputeAssign()) {
            throw new BusinessException(CommerceErrorCode.DISPUTE_ASSIGNMENT_FORBIDDEN);
        }
    }

    private String sanitizeIdentifier(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Dispute identifier is required");
        }
        String trimmed = raw.trim();
        if (trimmed.length() > 80 || trimmed.contains("/") || trimmed.contains("\\")
                || trimmed.contains("..") || trimmed.contains("%")) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Invalid dispute identifier");
        }
        return trimmed;
    }

    private void assertNoOpenDbTransaction() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException(
                    "Cross-service authorization calls must execute outside local database transactions"
            );
        }
    }
}
