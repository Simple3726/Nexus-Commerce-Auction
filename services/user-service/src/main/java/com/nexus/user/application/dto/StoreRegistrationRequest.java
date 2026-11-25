package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = true)
public record StoreRegistrationRequest(
        @JsonProperty("store_name")
        @JsonAlias({"storeName", "store_name"})
        @NotBlank(message = "Store name is required")
        @Size(max = 120, message = "Store name must not exceed 120 characters")
        String storeName,

        @JsonProperty("phone")
        @JsonAlias({"phone", "phone_number", "phoneNumber"})
        @NotBlank(message = "Phone number is required")
        @Size(max = 20, message = "Phone number must not exceed 20 characters")
        String phone,

        @JsonProperty("email")
        @JsonAlias({"email", "store_email", "storeEmail"})
        @NotBlank(message = "Contact email is required")
        @Email(message = "Contact email must be a valid email address")
        @Size(max = 200, message = "Contact email must not exceed 200 characters")
        String email,

        @JsonProperty("business_type")
        @JsonAlias({"businessType", "business_type"})
        String businessType,

        @JsonProperty("identification_number")
        @JsonAlias({"identificationNumber", "identification_number", "taxCode", "tax_code", "identityNumber"})
        @NotBlank(message = "Citizen ID or Tax Code is required")
        @Size(max = 50, message = "Identification number must not exceed 50 characters")
        String identificationNumber,

        @JsonProperty("pickup_address")
        @JsonAlias({"pickupAddress", "pickup_address", "street", "streetAddress"})
        @NotBlank(message = "Warehouse/Pickup street address is required")
        @Size(max = 255, message = "Pickup address must not exceed 255 characters")
        String pickupAddress,

        @JsonProperty("city")
        @JsonAlias({"city", "province"})
        @NotBlank(message = "Province / City is required")
        @Size(max = 100, message = "City must not exceed 100 characters")
        String city,

        @JsonProperty("ward")
        @JsonAlias({"ward", "commune"})
        @Size(max = 100, message = "Ward must not exceed 100 characters")
        String ward,

        @JsonProperty("description")
        @JsonAlias({"description", "bio"})
        String description,

        @JsonProperty("bank_name")
        @JsonAlias({"bankName", "bank_name"})
        String bankName,

        @JsonProperty("bank_account_number")
        @JsonAlias({"bankAccountNumber", "bank_account_number"})
        String bankAccountNumber,

        @JsonProperty("bank_account_holder")
        @JsonAlias({"bankAccountHolder", "bank_account_holder"})
        String bankAccountHolder,

        @JsonProperty("cccd_front_url")
        @JsonAlias({"cccdFrontUrl", "cccd_front_url"})
        String cccdFrontUrl,

        @JsonProperty("cccd_back_url")
        @JsonAlias({"cccdBackUrl", "cccd_back_url"})
        String cccdBackUrl,

        @JsonProperty("tax_document_url")
        @JsonAlias({"taxDocumentUrl", "tax_document_url", "businessLicenseUrl", "business_license_url"})
        String taxDocumentUrl,

        @JsonProperty("province_code")
        @JsonAlias({"provinceCode", "province_code", "pickupProvinceCode", "pickup_province_code"})
        String provinceCode,

        @JsonProperty("ward_code")
        @JsonAlias({"wardCode", "ward_code", "pickupWardCode", "pickup_ward_code"})
        String wardCode,

        @JsonProperty("pickup_address_detail")
        @JsonAlias({"pickupAddressDetail", "pickup_address_detail", "addressDetail", "address_detail"})
        String pickupAddressDetail,

        @JsonProperty("provider_place_id")
        @JsonAlias({"providerPlaceId", "provider_place_id", "pickupProviderPlaceId", "pickup_provider_place_id", "placeId", "place_id"})
        String providerPlaceId,

        @JsonProperty("pickup_latitude")
        @JsonAlias({"pickupLatitude", "pickup_latitude", "latitude", "lat"})
        java.math.BigDecimal pickupLatitude,

        @JsonProperty("pickup_longitude")
        @JsonAlias({"pickupLongitude", "pickup_longitude", "longitude", "lng"})
        java.math.BigDecimal pickupLongitude,

        @JsonProperty("verification_status")
        @JsonAlias({"verificationStatus", "verification_status"})
        String verificationStatus,

        @JsonProperty("verified")
        @JsonAlias({"verified", "isVerified", "is_verified"})
        Boolean verified,

        @JsonProperty("verification_token")
        @JsonAlias({"verificationToken", "verification_token"})
        @Size(max = 2048, message = "Verification token must not exceed 2048 characters")
        String verificationToken,

        @JsonProperty("pin_confirmation_token")
        @JsonAlias({"pinConfirmationToken", "pin_confirmation_token"})
        @Size(max = 2048, message = "Pin confirmation token must not exceed 2048 characters")
        String pinConfirmationToken
) {
    @com.fasterxml.jackson.annotation.JsonCreator
    public StoreRegistrationRequest {
    }

    public StoreRegistrationRequest(
            String storeName,
            String phone,
            String email,
            String businessType,
            String identificationNumber,
            String pickupAddress,
            String city,
            String ward,
            String description) {
        this(storeName, phone, email, businessType, identificationNumber, pickupAddress, city, ward, description,
                null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null);
    }

    public StoreRegistrationRequest(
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
            String taxDocumentUrl) {
        this(storeName, phone, email, businessType, identificationNumber, pickupAddress, city, ward, description,
                bankName, bankAccountNumber, bankAccountHolder, cccdFrontUrl, cccdBackUrl, taxDocumentUrl,
                null, null, null, null, null, null, null, null, null, null);
    }

    public StoreRegistrationRequest(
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
            String provinceCode,
            String wardCode,
            String pickupAddressDetail,
            String providerPlaceId,
            java.math.BigDecimal pickupLatitude,
            java.math.BigDecimal pickupLongitude,
            String verificationStatus,
            Boolean verified) {
        this(storeName, phone, email, businessType, identificationNumber, pickupAddress, city, ward, description,
                bankName, bankAccountNumber, bankAccountHolder, cccdFrontUrl, cccdBackUrl, taxDocumentUrl,
                provinceCode, wardCode, pickupAddressDetail, providerPlaceId, pickupLatitude, pickupLongitude,
                verificationStatus, verified, null, null);
    }

    public StoreRegistrationRequest(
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
            String provinceCode,
            String wardCode,
            String pickupAddressDetail,
            String providerPlaceId,
            java.math.BigDecimal pickupLatitude,
            java.math.BigDecimal pickupLongitude,
            String verificationStatus,
            Boolean verified,
            String verificationToken) {
        this(storeName, phone, email, businessType, identificationNumber, pickupAddress, city, ward, description,
                bankName, bankAccountNumber, bankAccountHolder, cccdFrontUrl, cccdBackUrl, taxDocumentUrl,
                provinceCode, wardCode, pickupAddressDetail, providerPlaceId, pickupLatitude, pickupLongitude,
                verificationStatus, verified, verificationToken, null);
    }
}

