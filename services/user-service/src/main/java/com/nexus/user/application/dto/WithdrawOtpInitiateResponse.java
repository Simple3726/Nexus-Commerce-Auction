package com.nexus.user.application.dto;

import lombok.Builder;

import java.math.BigDecimal;

/**
 * Response returned after initiating or resending a withdrawal Email OTP request.
 */
@Builder
public record WithdrawOtpInitiateResponse(
        String walletType,
        String maskedEmail,
        BigDecimal amount,
        String bankCode,
        String bankAccountNumber,
        String bankAccountHolder,
        int expiresInSeconds,
        int resendCooldownSeconds
) {
}
