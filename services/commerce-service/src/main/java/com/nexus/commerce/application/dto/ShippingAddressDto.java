package com.nexus.commerce.application.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Builder;

@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public record ShippingAddressDto(
        String fullName,
        String phone,
        String street,
        String ward,
        // Optional: omitted in Vietnam 2-level administrative system (province + ward)
        String district,
        String city,
        String country,
        String verificationStatus
) {
    public ShippingAddressDto {
        if (country == null || country.isBlank()) {
            country = "Vietnam";
        }
    }

    public ShippingAddressDto(
            String fullName,
            String phone,
            String street,
            String ward,
            String district,
            String city,
            String country
    ) {
        this(fullName, phone, street, ward, district, city, country, null);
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

