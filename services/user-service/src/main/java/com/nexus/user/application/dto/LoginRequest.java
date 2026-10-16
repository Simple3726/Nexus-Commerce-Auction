package com.nexus.user.application.dto;

import jakarta.validation.constraints.NotBlank;

/** POST /api/v1/auth/login – request DTO with Bean Validation */
public record LoginRequest(
        @NotBlank(message = "Identifier must not be blank")
        String identifier,

        @NotBlank(message = "Password must not be blank")
        String password
) {}
