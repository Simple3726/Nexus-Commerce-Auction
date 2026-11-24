package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record UserAddressResponse(
        UUID id,
        @JsonProperty("user_id") UUID userId,
        String label,
        @JsonProperty("recipient_name") String recipientName,
        @JsonProperty("phone_number") String phoneNumber,
        String province,
        String ward,
        @JsonProperty("street_address") String streetAddress,
        @JsonProperty("full_address") String fullAddress,
        String country,
        @JsonProperty("delivery_notes") String deliveryNotes,
        BigDecimal latitude,
        BigDecimal longitude,
        @JsonProperty("provider_place_id") String providerPlaceId,
        @JsonProperty("map_provider") String mapProvider,
        @JsonProperty("is_default") Boolean isDefault,
        @JsonProperty("address_type") String addressType,
        @JsonProperty("province_code") String provinceCode,
        @JsonProperty("ward_code") String wardCode,
        @JsonProperty("ghn_province_id") Long ghnProvinceId,
        @JsonProperty("ghn_ward_id") Long ghnWardId,
        @JsonProperty("ghn_mapping_status") String ghnMappingStatus,
        @JsonProperty("admin_catalog_version") String adminCatalogVersion,
        @JsonProperty("verified_street_address") String verifiedStreetAddress,
        @JsonProperty("address_detail") String addressDetail,
        @JsonProperty("formatted_address") String formattedAddress,
        @JsonProperty("verification_status") String verificationStatus,
        @JsonProperty("verification_provider") String verificationProvider,
        @JsonProperty("location_precision") String locationPrecision,
        @JsonProperty("spatial_verification_status") String spatialVerificationStatus,
        @JsonProperty("verified_at") Instant verifiedAt,
        @JsonProperty("verification_failure_reason") String verificationFailureReason,
        @JsonProperty("created_at") Instant createdAt,
        @JsonProperty("updated_at") Instant updatedAt
) {
    // CamelCase convenience getters for direct Frontend consumption
    @JsonProperty("addressType")
    public String getAddressTypeCamel() { return addressType; }

    @JsonProperty("provinceCode")
    public String getProvinceCodeCamel() { return provinceCode; }

    @JsonProperty("wardCode")
    public String getWardCodeCamel() { return wardCode; }

    @JsonProperty("ghnProvinceId")
    public Long getGhnProvinceIdCamel() { return ghnProvinceId; }

    @JsonProperty("ghnWardId")
    public Long getGhnWardIdCamel() { return ghnWardId; }

    @JsonProperty("ghnMappingStatus")
    public String getGhnMappingStatusCamel() { return ghnMappingStatus; }

    @JsonProperty("adminCatalogVersion")
    public String getAdminCatalogVersionCamel() { return adminCatalogVersion; }

    @JsonProperty("verifiedStreetAddress")
    public String getVerifiedStreetAddressCamel() { return verifiedStreetAddress; }

    @JsonProperty("addressDetail")
    public String getAddressDetailCamel() { return addressDetail; }

    @JsonProperty("formattedAddress")
    public String getFormattedAddressCamel() { return formattedAddress; }

    @JsonProperty("verificationStatus")
    public String getVerificationStatusCamel() { return verificationStatus; }

    @JsonProperty("verificationProvider")
    public String getVerificationProviderCamel() { return verificationProvider; }

    @JsonProperty("locationPrecision")
    public String getLocationPrecisionCamel() { return locationPrecision; }

    @JsonProperty("spatialVerificationStatus")
    public String getSpatialVerificationStatusCamel() { return spatialVerificationStatus; }

    @JsonProperty("verifiedAt")
    public Instant getVerifiedAtCamel() { return verifiedAt; }

    @JsonProperty("verificationFailureReason")
    public String getVerificationFailureReasonCamel() { return verificationFailureReason; }
    @JsonProperty("recipientName")
    public String getRecipientNameCamel() {
        return recipientName;
    }

    @JsonProperty("phone")
    public String getPhone() {
        return phoneNumber;
    }

    @JsonProperty("city")
    public String getCity() {
        return province;
    }

    @JsonProperty("addressLine")
    public String getAddressLine() {
        return streetAddress;
    }

    @JsonProperty("fullAddress")
    public String getFullAddressCamel() {
        return fullAddress;
    }

    @JsonProperty("deliveryNotes")
    public String getDeliveryNotesCamel() {
        return deliveryNotes;
    }

    @JsonProperty("providerPlaceId")
    public String getProviderPlaceIdCamel() {
        return providerPlaceId;
    }

    @JsonProperty("mapProvider")
    public String getMapProviderCamel() {
        return mapProvider;
    }

    @JsonProperty("isDefault")
    public Boolean getIsDefaultCamel() {
        return isDefault;
    }
}

