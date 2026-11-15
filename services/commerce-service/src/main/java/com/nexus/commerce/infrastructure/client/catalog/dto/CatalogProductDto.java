package com.nexus.commerce.infrastructure.client.catalog.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record CatalogProductDto(
        UUID id,
        UUID sellerId,
        String status,
        String name,
        BigDecimal displayPrice,
        String location,
        Integer beds,
        Integer baths,
        String area,
        Boolean realEstateCategory,
        String agentName,
        String agentPhone,
        List<String> configuredTimeSlots,
        UUID categoryId
) {
    public CatalogProductDto(
            UUID id,
            UUID sellerId,
            String status,
            String name,
            BigDecimal displayPrice,
            String location,
            Integer beds,
            Integer baths,
            String area,
            Boolean realEstateCategory,
            String agentName,
            String agentPhone,
            List<String> configuredTimeSlots
    ) {
        this(id, sellerId, status, name, displayPrice, location, beds, baths, area,
                realEstateCategory, agentName, agentPhone, configuredTimeSlots, null);
    }

    public CatalogProductDto(UUID id, UUID sellerId, String status) {
        this(id, sellerId, status, null, null, null, null, null, null, null, null, null, null, null);
    }

    public CatalogProductDto(UUID id, UUID sellerId, String status, String name) {
        this(id, sellerId, status, name, null, null, null, null, null, null, null, null, null, null);
    }

    public CatalogProductDto(
            UUID id,
            UUID sellerId,
            String status,
            String name,
            BigDecimal displayPrice,
            String location,
            Integer beds,
            Integer baths,
            String area,
            Boolean realEstateCategory
    ) {
        this(
                id,
                sellerId,
                status,
                name,
                displayPrice,
                location,
                beds,
                baths,
                area,
                realEstateCategory,
                null,
                null,
                null,
                null
        );
    }
}
