package com.nexus.user.domain.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát ra sau khi user đăng ký thành công.
 * Consumers: Notification Service (gửi email welcome).
 */
public record UserRegistered(
        String eventId,
        String eventType,
        Instant occurredAt,
        String traceId,
        UUID userId,
        String email,
        String role,
        String fullName
) {
    public UserRegistered {
        if (eventType == null) throw new IllegalArgumentException("eventType required");
    }
}
