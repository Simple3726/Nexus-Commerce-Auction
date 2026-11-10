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
        @JsonProperty("created_at") Instant createdAt,
        @JsonProperty("updated_at") Instant updatedAt
) {
    // CamelCase convenience getters for direct Frontend consumption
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

