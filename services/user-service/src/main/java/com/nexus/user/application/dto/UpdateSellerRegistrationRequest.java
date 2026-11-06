package com.nexus.user.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.time.LocalDate;

public record UpdateSellerRegistrationRequest(
        @NotBlank(message = "Store name must not be blank")
        String storeName,

        @NotBlank(message = "Store slug must not be blank")
        @Pattern(regexp = "^[a-z0-9-]+$", message = "Store slug must be lowercase alphanumeric with hyphens")
        String storeSlug,

        String storeBio,
        String storeLogoUrl,
        String storeBannerUrl,
        String contactEmail,
        String contactPhone,

        @NotBlank(message = "Pickup address must not be blank")
        String pickupAddress,

        @NotBlank(message = "Pickup city must not be blank")
        String pickupCity,

        String pickupDistrict,
        String pickupWard,

        @NotBlank(message = "Full name on ID must not be blank")
        String identityFullName,

        @NotBlank(message = "Identification number must not be blank")
        @Pattern(regexp = "^[0-9]{9,12}$", message = "ID number must be 9 to 12 digits")
        String identityNumber,

        LocalDate identityIssueDate,
        String identityIssuePlace,

        @NotBlank(message = "Front CCCD photo URL must not be blank")
        String cccdFrontUrl,

        @NotBlank(message = "Back CCCD photo URL must not be blank")
        String cccdBackUrl,

        @NotBlank(message = "Portrait selfie photo URL must not be blank")
        String portraitUrl,

        String businessType,

        @NotBlank(message = "Tax code must not be blank")
        String taxCode,

        String taxRegisteredName,
        String taxRegisteredAddress,
        String businessLicenseUrl,

        @NotBlank(message = "Bank code must not be blank")
        String bankCode,

        @NotBlank(message = "Bank account number must not be blank")
        String bankAccountNumber,

        @NotBlank(message = "Bank account holder must not be blank")
        String bankAccountHolder,

        @NotNull(message = "Terms must be accepted")
        Boolean termsAccepted
) {}

