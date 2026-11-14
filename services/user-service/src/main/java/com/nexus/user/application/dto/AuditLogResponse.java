package com.nexus.user.application.dto;

import java.time.Instant;
import java.util.UUID;

public record AuditLogResponse(
        UUID id,
        Instant timestamp,
        Instant createdAt,
        String relativeTime,
        String action,
        String service,
        String category,
        ActorInfo actor,
        String ip,
        String ipAddress,
        String location,
        String targetType,
        String targetId,
        String hashFull,
        String hashShort,
        String sha256,
        Object payload
) {
    public record ActorInfo(
            String id,
            String name,
            String role,
            String type
    ) {}
}
