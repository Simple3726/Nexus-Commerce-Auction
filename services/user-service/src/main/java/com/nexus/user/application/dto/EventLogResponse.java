package com.nexus.user.application.dto;

import java.time.Instant;

public record EventLogResponse(
        String id,
        String eventId,
        Instant timestamp,
        Instant createdAt,
        String relativeTime,
        String action,
        String eventType,
        String service,
        String severity,
        String message,
        OperatorInfo operator,
        Object payload
) {
    public record OperatorInfo(
            String id,
            String name,
            String type
    ) {}
}
