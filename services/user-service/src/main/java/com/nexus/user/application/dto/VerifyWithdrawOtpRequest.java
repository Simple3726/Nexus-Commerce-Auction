package com.nexus.user.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Request body to verify an Email OTP code and execute a pending wallet withdrawal.
 */
public record VerifyWithdrawOtpRequest(
        String walletType,
        @NotBlank(message = "OTP code is required")
        @Pattern(regexp = "^\\d{6}$", message = "OTP code must be exactly 6 digits")
        String otpCode
) {
}
