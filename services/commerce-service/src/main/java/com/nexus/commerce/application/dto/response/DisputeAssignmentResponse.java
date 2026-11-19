package com.nexus.commerce.application.dto.response;

import com.nexus.commerce.application.service.DisputeAssignmentService.AssignmentView;

import java.time.Instant;
import java.util.UUID;

public record DisputeAssignmentResponse(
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
    public static DisputeAssignmentResponse fromView(AssignmentView view) {
        return new DisputeAssignmentResponse(
                view.assignmentId(),
                view.disputeId(),
                view.adminId(),
                view.assignmentRole(),
                view.status(),
                view.assignedBy(),
                view.assignedAt(),
                view.revokedBy(),
                view.revokedAt(),
                view.revokeReason(),
                view.version()
        );
    }
}
