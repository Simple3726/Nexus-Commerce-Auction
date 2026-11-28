package com.nexus.user.application.dto;

/**
 * Request body to resend a withdrawal Email OTP code for an active pending withdrawal session.
 */
public record ResendWithdrawOtpRequest(
        String walletType
) {
}
