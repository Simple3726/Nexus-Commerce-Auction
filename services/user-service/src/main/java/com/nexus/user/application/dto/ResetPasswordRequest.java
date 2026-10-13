package com.nexus.user.application.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Request đặt lại mật khẩu bằng mã OTP nhận từ email.
 * POST /api/v1/auth/reset-password
 */
public record ResetPasswordRequest(
        @NotBlank(message = "Email must not be blank")
        @Email(message = "Email format is invalid")
        String email,

        @NotBlank(message = "Verification code must not be blank")
        @Pattern(regexp = "^[0-9]{6}$", message = "Verification code must be 6 digits")
        String code,

        @NotBlank(message = "New password must not be blank")
        @Size(min = 8, max = 100, message = "New password must be between 8 and 100 characters")
        String newPassword
) {}
