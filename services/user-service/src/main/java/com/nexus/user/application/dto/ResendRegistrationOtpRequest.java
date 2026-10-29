package com.nexus.user.application.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

/**
 * Request gửi lại mã OTP 6 chữ số cho phiên đăng ký đang chờ xác thực.
 * POST /api/v1/auth/register/resend-otp
 */
public record ResendRegistrationOtpRequest(
        @NotBlank(message = "Email must not be blank")
        @Email(message = "Email format is invalid")
        String email
) {}

