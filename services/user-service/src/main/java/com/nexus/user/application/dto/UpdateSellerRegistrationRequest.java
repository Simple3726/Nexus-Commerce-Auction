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
        Boolean termsAccepted,

        String pickupProvinceCode,
        String pickupWardCode,
        String pickupAddressDetail,
        String pickupProviderPlaceId,
        java.math.BigDecimal pickupLatitude,
        java.math.BigDecimal pickupLongitude,
        String verificationStatus,
        Boolean verified,
        @com.fasterxml.jackson.annotation.JsonProperty("verification_token")
        @com.fasterxml.jackson.annotation.JsonAlias({"verificationToken", "verification_token"})
        @jakarta.validation.constraints.Size(max = 2048, message = "Verification token must not exceed 2048 characters")
        String verificationToken,

        @com.fasterxml.jackson.annotation.JsonProperty("pin_confirmation_token")
        @com.fasterxml.jackson.annotation.JsonAlias({"pinConfirmationToken", "pin_confirmation_token"})
        @jakarta.validation.constraints.Size(max = 2048, message = "Pin confirmation token must not exceed 2048 characters")
        String pinConfirmationToken
) {
    @com.fasterxml.jackson.annotation.JsonCreator
    public UpdateSellerRegistrationRequest {
    }

    public UpdateSellerRegistrationRequest(
            String storeName, String storeSlug, String storeBio, String storeLogoUrl, String storeBannerUrl,
            String contactEmail, String contactPhone, String pickupAddress, String pickupCity, String pickupDistrict,
            String pickupWard, String identityFullName, String identityNumber, LocalDate identityIssueDate,
            String identityIssuePlace, String cccdFrontUrl, String cccdBackUrl, String portraitUrl,
            String businessType, String taxCode, String taxRegisteredName, String taxRegisteredAddress,
            String businessLicenseUrl, String bankCode, String bankAccountNumber, String bankAccountHolder,
            Boolean termsAccepted
    ) {
        this(storeName, storeSlug, storeBio, storeLogoUrl, storeBannerUrl, contactEmail, contactPhone,
                pickupAddress, pickupCity, pickupDistrict, pickupWard, identityFullName, identityNumber,
                identityIssueDate, identityIssuePlace, cccdFrontUrl, cccdBackUrl, portraitUrl,
                businessType, taxCode, taxRegisteredName, taxRegisteredAddress, businessLicenseUrl,
                bankCode, bankAccountNumber, bankAccountHolder, termsAccepted,
                null, null, null, null, null, null, null, null, null, null);
    }

    public UpdateSellerRegistrationRequest(
            String storeName, String storeSlug, String storeBio, String storeLogoUrl, String storeBannerUrl,
            String contactEmail, String contactPhone, String pickupAddress, String pickupCity, String pickupDistrict,
            String pickupWard, String identityFullName, String identityNumber, LocalDate identityIssueDate,
            String identityIssuePlace, String cccdFrontUrl, String cccdBackUrl, String portraitUrl,
            String businessType, String taxCode, String taxRegisteredName, String taxRegisteredAddress,
            String businessLicenseUrl, String bankCode, String bankAccountNumber, String bankAccountHolder,
            Boolean termsAccepted, String pickupProvinceCode, String pickupWardCode, String pickupAddressDetail,
            String pickupProviderPlaceId, java.math.BigDecimal pickupLatitude, java.math.BigDecimal pickupLongitude,
            String verificationStatus, Boolean verified
    ) {
        this(storeName, storeSlug, storeBio, storeLogoUrl, storeBannerUrl, contactEmail, contactPhone,
                pickupAddress, pickupCity, pickupDistrict, pickupWard, identityFullName, identityNumber,
                identityIssueDate, identityIssuePlace, cccdFrontUrl, cccdBackUrl, portraitUrl,
                businessType, taxCode, taxRegisteredName, taxRegisteredAddress, businessLicenseUrl,
                bankCode, bankAccountNumber, bankAccountHolder, termsAccepted,
                pickupProvinceCode, pickupWardCode, pickupAddressDetail, pickupProviderPlaceId,
                pickupLatitude, pickupLongitude, verificationStatus, verified, null, null);
    }

    public UpdateSellerRegistrationRequest(
            String storeName, String storeSlug, String storeBio, String storeLogoUrl, String storeBannerUrl,
            String contactEmail, String contactPhone, String pickupAddress, String pickupCity, String pickupDistrict,
            String pickupWard, String identityFullName, String identityNumber, LocalDate identityIssueDate,
            String identityIssuePlace, String cccdFrontUrl, String cccdBackUrl, String portraitUrl,
            String businessType, String taxCode, String taxRegisteredName, String taxRegisteredAddress,
            String businessLicenseUrl, String bankCode, String bankAccountNumber, String bankAccountHolder,
            Boolean termsAccepted, String pickupProvinceCode, String pickupWardCode, String pickupAddressDetail,
            String pickupProviderPlaceId, java.math.BigDecimal pickupLatitude, java.math.BigDecimal pickupLongitude,
            String verificationStatus, Boolean verified, String verificationToken
    ) {
        this(storeName, storeSlug, storeBio, storeLogoUrl, storeBannerUrl, contactEmail, contactPhone,
                pickupAddress, pickupCity, pickupDistrict, pickupWard, identityFullName, identityNumber,
                identityIssueDate, identityIssuePlace, cccdFrontUrl, cccdBackUrl, portraitUrl,
                businessType, taxCode, taxRegisteredName, taxRegisteredAddress, businessLicenseUrl,
                bankCode, bankAccountNumber, bankAccountHolder, termsAccepted,
                pickupProvinceCode, pickupWardCode, pickupAddressDetail, pickupProviderPlaceId,
                pickupLatitude, pickupLongitude, verificationStatus, verified, verificationToken, null);
    }
}

