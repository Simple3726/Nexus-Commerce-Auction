package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

@JsonIgnoreProperties(ignoreUnknown = true)
public record UserAddressRequest(
        @JsonProperty("label")
        @JsonAlias({"label", "title"})
        @Size(max = 80, message = "Address label must not exceed 80 characters")
        String label,

        @JsonProperty("recipient_name")
        @JsonAlias({"recipientName", "recipient_name"})
        @NotBlank(message = "Recipient name is required")
        @Size(max = 100, message = "Recipient name must not exceed 100 characters")
        String recipientName,

        @JsonProperty("phone_number")
        @JsonAlias({"phoneNumber", "phone_number", "phone"})
        @NotBlank(message = "Phone number is required")
        @Size(max = 20, message = "Phone number must not exceed 20 characters")
        String phoneNumber,

        @JsonProperty("province")
        @JsonAlias({"province", "city"})
        @NotBlank(message = "Province / City is required")
        @Size(max = 100, message = "Province / City must not exceed 100 characters")
        String province,

        @JsonProperty("ward")
        @JsonAlias({"ward", "district"})
        @Size(max = 100, message = "Ward / Commune must not exceed 100 characters")
        String ward,

        @JsonProperty("street_address")
        @JsonAlias({"streetAddress", "street_address", "addressLine", "address_line", "street"})
        @NotBlank(message = "Street address is required")
        @Size(max = 255, message = "Street address must not exceed 255 characters")
        String streetAddress,

        @JsonProperty("full_address")
        @JsonAlias({"fullAddress", "full_address"})
        @Size(max = 500, message = "Full address must not exceed 500 characters")
        String fullAddress,

        @JsonProperty("country")
        @JsonAlias({"country"})
        @Size(max = 80, message = "Country must not exceed 80 characters")
        String country,

        @JsonProperty("delivery_notes")
        @JsonAlias({"deliveryNotes", "delivery_notes"})
        @Size(max = 255, message = "Delivery notes must not exceed 255 characters")
        String deliveryNotes,

        @JsonProperty("latitude")
        @JsonAlias({"latitude", "lat"})
        @DecimalMin(value = "-90.0", message = "Latitude must be >= -90.0")
        @DecimalMax(value = "90.0", message = "Latitude must be <= 90.0")
        BigDecimal latitude,

        @JsonProperty("longitude")
        @JsonAlias({"longitude", "lng", "lon"})
        @DecimalMin(value = "-180.0", message = "Longitude must be >= -180.0")
        @DecimalMax(value = "180.0", message = "Longitude must be <= 180.0")
        BigDecimal longitude,

        @JsonProperty("provider_place_id")
        @JsonAlias({"providerPlaceId", "provider_place_id", "placeId", "place_id"})
        @Size(max = 255, message = "Provider place ID must not exceed 255 characters")
        String providerPlaceId,

        @JsonProperty("map_provider")
        @JsonAlias({"mapProvider", "map_provider"})
        @Size(max = 30, message = "Map provider must not exceed 30 characters")
        String mapProvider,

        @JsonProperty("is_default")
        @JsonAlias({"isDefault", "is_default"})
        Boolean isDefault
) {
    @JsonCreator
    public UserAddressRequest {
    }
}

