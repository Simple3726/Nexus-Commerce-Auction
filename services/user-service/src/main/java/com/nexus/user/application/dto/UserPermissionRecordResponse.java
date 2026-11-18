package com.nexus.user.application.dto;

import java.time.Instant;
import java.util.UUID;

public record UserPermissionRecordResponse(
        UUID id,
        UUID userId,
        String permissionCode,
        String status,
        String grantSource,
        UUID grantedBy,
        Instant grantedAt,
        String grantReason,
        UUID revokedBy,
        Instant revokedAt,
        String revokeReason,
        long version
) {
}
