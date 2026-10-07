package com.nexus.user.user.dto;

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
