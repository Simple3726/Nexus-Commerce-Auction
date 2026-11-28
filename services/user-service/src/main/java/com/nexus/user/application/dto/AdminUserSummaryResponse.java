package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AdminUserSummaryResponse(
        UUID id,
        String fullName,
        String email,
        String phone,
        String role,
        String status,
        Integer trustScore,
        String identificationNumber,
        String gender,
        String address,
        LocalDate dob,
        Integer auctionsWon,
        Integer totalTx,
        Instant createdAt,
        String avatarUrl
) {
    public AdminUserSummaryResponse(
            UUID id,
            String fullName,
            String email,
            String phone,
            String role,
            String status,
            Integer trustScore,
            String identificationNumber,
            String gender,
            String address,
            LocalDate dob
    ) {
        this(id, fullName, email, phone, role, status, trustScore, identificationNumber, gender, address, dob, null, null, null, null);
    }

    public AdminUserSummaryResponse(
            UUID id,
            String fullName,
            String email,
            String phone,
            String role,
            String status,
            Integer trustScore,
            String identificationNumber,
            String gender,
            String address,
            LocalDate dob,
            Integer auctionsWon,
            Integer totalTx
    ) {
        this(id, fullName, email, phone, role, status, trustScore, identificationNumber, gender, address, dob, auctionsWon, totalTx, null, null);
    }
}
