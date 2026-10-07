package com.nexus.user.application.dto;

/** GET /api/v1/users/me – response */
public record UserProfileResponse(
        String id,
        String fullName,
        String email,
        String phone,
        String gender,
        String role,
        int reputationScore,
        int auctionsWon,
        int totalTx
) {}
