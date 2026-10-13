package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AdminUserDetailResponse(
        UUID id,
        String fullName,
        String email,
        String phone,
        String role,
        String status,
        Integer trustScore,
        Integer auctionsWon,
        Integer totalTx,
        String identificationNumber,
        String gender,
        String address,
        LocalDate dob,
        Instant createdAt,
        Instant updatedAt
) {}
