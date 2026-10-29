package com.nexus.user.domain.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát ra khi người dùng đăng ký tài khoản thường và cần xác thực OTP qua email.
 * Consumers: Notification Service (gửi email chứa mã OTP 6 chữ số cho người dùng).
 */
public record RegistrationOtpRequested(
        String eventId,
        String eventType,
        Instant occurredAt,
        String traceId,
        UUID userId,
        String email,
        String fullName,
        String otpCode
) {
    public RegistrationOtpRequested {
        if (eventType == null) throw new IllegalArgumentException("eventType required");
    }
}

