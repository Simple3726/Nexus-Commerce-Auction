package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AdminStoreRegistrationDetailResponse(
        UUID id,
        UUID userId,
        String applicantName,
        String applicantEmail,
        String applicantPhone,
        String storeName,
        String phone,
        String email,
        String businessType,
        String identificationNumber,
        String pickupAddress,
        String city,
        String ward,
        String description,
        String bankName,
        String bankAccountNumber,
        String bankAccountHolder,
        String cccdFrontUrl,
        String cccdBackUrl,
        String taxDocumentUrl,
        String status,
        String rejectionReason,
        UUID reviewedBy,
        String reviewedByName,
        Instant reviewedAt,
        Instant createdAt,
        Instant updatedAt
) {}

