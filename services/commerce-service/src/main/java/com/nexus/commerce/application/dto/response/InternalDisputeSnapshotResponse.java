package com.nexus.commerce.application.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Minimal canonical dispute snapshot exposed strictly on internal service-to-service API
 * for complaint chat authorization and context binding. Excludes payment and escrow internals.
 */
public record InternalDisputeSnapshotResponse(
        UUID disputeId,
        String disputeCode,
        UUID orderId,
        UUID buyerId,
        String buyerName,
        UUID sellerId,
        String sellerName,
        String itemTitle,
        String reasonTitle,
        String status,
        boolean hasVerifiedParticipantUuids,
        List<AssignedAdminSnapshot> activeAssignedAdmins,
        long assignmentVersion
) {
    public InternalDisputeSnapshotResponse(
            UUID disputeId,
            String disputeCode,
            UUID orderId,
            UUID buyerId,
            String buyerName,
            UUID sellerId,
            String sellerName,
            String itemTitle,
            String reasonTitle,
            String status,
            boolean hasVerifiedParticipantUuids
    ) {
        this(
                disputeId,
                disputeCode,
                orderId,
                buyerId,
                buyerName,
                sellerId,
                sellerName,
                itemTitle,
                reasonTitle,
                status,
                hasVerifiedParticipantUuids,
                List.of(),
                0L
        );
    }

    public InternalDisputeSnapshotResponse {
        activeAssignedAdmins = activeAssignedAdmins != null ? List.copyOf(activeAssignedAdmins) : List.of();
    }

    public record AssignedAdminSnapshot(
            UUID adminId,
            String assignmentRole,
            Instant assignedAt,
            UUID assignedBy
    ) {
    }
}
