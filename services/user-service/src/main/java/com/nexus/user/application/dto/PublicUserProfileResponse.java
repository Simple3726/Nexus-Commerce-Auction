package com.nexus.user.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record PublicUserProfileResponse(
        UUID id,
        String fullName,
        String storeName,
        String role,
        Integer trustScore,
        Integer totalTx,
        Integer auctionsWon,
        String avatarUrl,
        String bio,
        String alias
) {}

