package com.nexus.user.application.dto;

import jakarta.validation.constraints.NotBlank;

/** POST /api/v1/auth/login – request DTO with Bean Validation */
public record LoginRequest(
        @NotBlank(message = "Email hoặc số điện thoại không được để trống")
        String identifier,

        @NotBlank(message = "Mật khẩu không được để trống")
        String password
) {}
