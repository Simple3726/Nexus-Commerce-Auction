package com.nexus.commerce.application.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Concurrency-safe Dispute Admin assignment and audit domain service.
 * Note: Public write HTTP endpoints remain disabled until User Service exposes
 * verified assignment authority claims/privileges (ASSIGNMENT AUTHORITY BLOCKER).
 */
public interface DisputeAssignmentService {

    int MAX_ACTIVE_ADMINS_PER_DISPUTE = 3;

    AssignmentView assignAdmin(
            String disputeIdentifier,
            UUID actorId,
            boolean callerHasVerifiedAssignmentAuthority,
            UUID targetAdminId,
            boolean targetIsVerifiedActiveAdmin,
            String assignmentRole,
            String reason
    );

    AssignmentView revokeAssignment(
            String disputeIdentifier,
            UUID actorId,
            boolean callerHasVerifiedAssignmentAuthority,
            UUID targetAdminId,
            String reason
    );

    AssignmentView revokeAssignmentById(
            String disputeIdentifier,
            UUID actorId,
            boolean callerHasVerifiedAssignmentAuthority,
            UUID assignmentId,
            String reason
    );

    List<AssignmentView> listActiveAssignments(UUID disputeId);

    List<AssignmentView> listActiveAssignmentsByIdentifier(String disputeIdentifier);

    List<AuditEntryView> listAuditLogs(UUID disputeId);

    record AssignmentView(
            UUID assignmentId,
            UUID disputeId,
            UUID adminId,
            String assignmentRole,
            String status,
            UUID assignedBy,
            Instant assignedAt,
            UUID revokedBy,
            Instant revokedAt,
            String revokeReason,
            long version
    ) {
    }

    record AuditEntryView(
            UUID auditId,
            UUID assignmentId,
            UUID disputeId,
            UUID adminId,
            String action,
            UUID actorId,
            String reason,
            String traceId,
            Instant occurredAt
    ) {
    }
}
