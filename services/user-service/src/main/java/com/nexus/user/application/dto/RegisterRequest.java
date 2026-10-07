package com.nexus.user.application.dto;

/** POST /api/v1/auth/register – request */
public record RegisterRequest(
        String fullName,
        String email,
        String phone,
        String password,
        String sellerType
) {}
