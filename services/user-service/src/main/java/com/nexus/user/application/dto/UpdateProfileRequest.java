package com.nexus.user.application.dto;

/** PUT /api/v1/users/me – request */
public record UpdateProfileRequest(
        String fullName,
        String phone,
        String gender
) {}
