package com.nexus.commerce.application.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Builder;

@Builder
public record ShippingAddressDto(
        @NotBlank(message = "Recipient full name is required")
        String fullName,

        @NotBlank(message = "Recipient phone is required")
        String phone,

        @NotBlank(message = "Street address is required")
        String street,

        String ward,

        // Optional: omitted in Vietnam 2-level administrative system (province + ward)
        String district,

        @NotBlank(message = "City or Province is required")
        String city,

        String country
) {
    public ShippingAddressDto {
        if (country == null || country.isBlank()) {
            country = "Vietnam";
        }
    }

    public String toFullAddressString() {
        StringBuilder sb = new StringBuilder();
        if (street != null && !street.isBlank()) sb.append(street.trim());
        if (ward != null && !ward.isBlank()) sb.append(", ").append(ward.trim());
        if (district != null && !district.isBlank()) sb.append(", ").append(district.trim());
        if (city != null && !city.isBlank()) sb.append(", ").append(city.trim());
        if (country != null && !country.isBlank()) sb.append(", ").append(country.trim());
        return sb.toString();
    }
}

