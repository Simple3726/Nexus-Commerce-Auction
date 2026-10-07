package com.nexus.user.application.dto;

/** POST /api/v1/auth/login – response */
public record TokenResponse(
        String accessToken,
        String refreshToken,
        long expiresIn
) {}
