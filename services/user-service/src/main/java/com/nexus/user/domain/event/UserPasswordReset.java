package com.nexus.user.domain.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát ra sau khi đặt lại mật khẩu thành công.
 * Consumers: Notification Service (gửi email thông báo bảo mật).
 */
public record UserPasswordReset(
        String eventId,
        String eventType,
        Instant occurredAt,
        String traceId,
        UUID userId,
        String email
) {
    public UserPasswordReset {
        if (eventType == null) throw new IllegalArgumentException("eventType required");
    }
}
