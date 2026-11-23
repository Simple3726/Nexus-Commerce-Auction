package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record StoreRegistrationStatusResponse(
        boolean hasSubmitted,
        String status, // NONE, PENDING_REVIEW, APPROVED, REJECTED
        UUID registrationId,
        String storeName,
        String phone,
        String email,
        String businessType,
        String identificationNumber,
        String pickupAddress,
        String city,
        String ward,
        String pickupProvinceCode,
        String pickupWardCode,
        Long ghnProvinceId,
        Long ghnWardId,
        String ghnMappingStatus,
        String verifiedPickupAddress,
        String pickupAddressDetail,
        String addressVerificationStatus,
        String pickupLocationPrecision,
        String spatialVerificationStatus,
        Instant addressVerifiedAt,
        String addressVerificationFailureReason,
        String description,
        String bankName,
        String bankAccountNumber,
        String bankAccountHolder,
        String cccdFrontUrl,
        String cccdBackUrl,
        String taxDocumentUrl,
        String rejectionReason,
        Instant submittedAt,
        Instant reviewedAt
) {
    public StoreRegistrationStatusResponse(
            boolean hasSubmitted, String status, UUID registrationId, String storeName, String phone, String email,
            String businessType, String identificationNumber, String pickupAddress, String city, String ward,
            String description, String bankName, String bankAccountNumber, String bankAccountHolder,
            String cccdFrontUrl, String cccdBackUrl, String taxDocumentUrl, String rejectionReason,
            Instant submittedAt, Instant reviewedAt
    ) {
        this(hasSubmitted, status, registrationId, storeName, phone, email, businessType, identificationNumber,
                pickupAddress, city, ward, null, null, null, null, null, null, null,
                null, null, null, null, null,
                description, bankName, bankAccountNumber, bankAccountHolder, cccdFrontUrl, cccdBackUrl,
                taxDocumentUrl, rejectionReason, submittedAt, reviewedAt);
    }
}

