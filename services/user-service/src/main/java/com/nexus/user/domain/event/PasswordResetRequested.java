package com.nexus.user.domain.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát ra khi có yêu cầu đặt lại mật khẩu.
 * Consumers: Notification Service (gửi email chứa mã OTP cho user).
 */
public record PasswordResetRequested(
        String eventId,
        String eventType,
        Instant occurredAt,
        String traceId,
        UUID userId,
        String email,
        String resetCode
) {
    public PasswordResetRequested {
        if (eventType == null) throw new IllegalArgumentException("eventType required");
    }
}
