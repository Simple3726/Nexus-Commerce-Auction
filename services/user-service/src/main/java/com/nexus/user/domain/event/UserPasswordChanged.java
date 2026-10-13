package com.nexus.user.domain.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát ra sau khi user tự đổi mật khẩu thành công.
 * Consumers: Notification Service (gửi email cảnh báo tài khoản vừa đổi mật khẩu).
 */
public record UserPasswordChanged(
        String eventId,
        String eventType,
        Instant occurredAt,
        String traceId,
        UUID userId,
        String email
) {
    public UserPasswordChanged {
        if (eventType == null) throw new IllegalArgumentException("eventType required");
    }
}
