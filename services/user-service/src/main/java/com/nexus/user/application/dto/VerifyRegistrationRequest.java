package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Request xác thực mã OTP 6 chữ số để hoàn tất đăng ký tài khoản thường.
 * POST /api/v1/auth/register/verify
 */
public record VerifyRegistrationRequest(
        @NotBlank(message = "Email must not be blank")
        @Email(message = "Email format is invalid")
        String email,

        @NotBlank(message = "OTP verification code must not be blank")
        @Pattern(regexp = "^[0-9]{6}$", message = "OTP verification code must be 6 digits")
        @JsonAlias({"code", "otp"})
        String otpCode
) {}

