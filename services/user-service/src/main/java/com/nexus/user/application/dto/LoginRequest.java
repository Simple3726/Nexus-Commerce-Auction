package com.nexus.user.application.dto;

/** POST /api/v1/auth/login – request */
public record LoginRequest(
        String identifier,
        String password
) {}
