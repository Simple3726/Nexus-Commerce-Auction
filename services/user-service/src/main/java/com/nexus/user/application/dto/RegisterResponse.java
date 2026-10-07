package com.nexus.user.application.dto;

/** POST /api/v1/auth/register – response */
public record RegisterResponse(
        String userId,
        String email,
        String role
) {}
