package com.nexus.commerce.infrastructure.client.catalog.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;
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
        Boolean realEstateCategory
) {
    public CatalogProductDto(UUID id, UUID sellerId, String status) {
        this(id, sellerId, status, null, null, null, null, null, null, null);
    }

    public CatalogProductDto(UUID id, UUID sellerId, String status, String name) {
        this(id, sellerId, status, name, null, null, null, null, null, null);
    }
}
