package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AdminStoreRegistrationSummaryDto(
        UUID id,
        UUID userId,
        String applicantName,
        String applicantEmail,
        String applicantPhone,
        String storeName,
        String businessType,
        String identificationNumber,
        String city,
        String status,
        Instant createdAt,
        Instant reviewedAt
) {}

