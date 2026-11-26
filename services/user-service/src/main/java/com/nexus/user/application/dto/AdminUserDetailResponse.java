package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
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
        Instant updatedAt,
        List<UserComplianceLogDto> complianceLogs,
        List<UserActivityLogDto> activityTrail,
        Integer totalAuctionsJoined,
        Boolean auctionStatsAvailable
) {
    public AdminUserDetailResponse(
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
    ) {
        this(
                id,
                fullName,
                email,
                phone,
                role,
                status,
                trustScore,
                auctionsWon,
                totalTx,
                identificationNumber,
                gender,
                address,
                dob,
                createdAt,
                updatedAt,
                Collections.emptyList(),
                Collections.emptyList(),
                null,
                null
        );
    }

    public AdminUserDetailResponse(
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
            Instant updatedAt,
            List<UserComplianceLogDto> complianceLogs,
            List<UserActivityLogDto> activityTrail
    ) {
        this(
                id,
                fullName,
                email,
                phone,
                role,
                status,
                trustScore,
                auctionsWon,
                totalTx,
                identificationNumber,
                gender,
                address,
                dob,
                createdAt,
                updatedAt,
                complianceLogs,
                activityTrail,
                null,
                null
        );
    }
}
