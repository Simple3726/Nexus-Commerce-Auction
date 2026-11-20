package com.nexus.user.domain.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain event published when a user initiates or resends a wallet withdrawal Email OTP.
 * Consumers: Notification Service (renders and dispatches the withdrawal OTP verification email).
 */
public record WithdrawOtpRequested(
        String eventId,
        String eventType,
        Instant occurredAt,
        String traceId,
        UUID userId,
        String email,
        String fullName,
        String walletType,
        String amount,
        String bankCode,
        String bankAccountNumber,
        String bankAccountHolder,
        String otpCode
) {
    public WithdrawOtpRequested {
        if (eventType == null) throw new IllegalArgumentException("eventType required");
    }
}
