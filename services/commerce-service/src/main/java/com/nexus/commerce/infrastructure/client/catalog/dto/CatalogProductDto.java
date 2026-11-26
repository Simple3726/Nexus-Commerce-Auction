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
        UUID categoryId,
        String categoryName,
        CatalogCategoryBriefDto category
) {
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CatalogCategoryBriefDto(
            UUID id,
            String name
    ) {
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
            Boolean realEstateCategory,
            String agentName,
            String agentPhone,
            List<String> configuredTimeSlots,
            UUID categoryId
    ) {
        this(id, sellerId, status, name, displayPrice, location, beds, baths, area,
                realEstateCategory, agentName, agentPhone, configuredTimeSlots, categoryId, null, null);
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
            Boolean realEstateCategory,
            String agentName,
            String agentPhone,
            List<String> configuredTimeSlots
    ) {
        this(id, sellerId, status, name, displayPrice, location, beds, baths, area,
                realEstateCategory, agentName, agentPhone, configuredTimeSlots, null, null, null);
    }

    public CatalogProductDto(UUID id, UUID sellerId, String status) {
        this(id, sellerId, status, null, null, null, null, null, null, null, null, null, null, null, null, null);
    }

    public CatalogProductDto(UUID id, UUID sellerId, String status, String name) {
        this(id, sellerId, status, name, null, null, null, null, null, null, null, null, null, null, null, null);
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
                null,
                null,
                null
        );
    }

    public UUID resolvedCategoryId() {
        if (categoryId != null) {
            return categoryId;
        }
        return category != null ? category.id() : null;
    }

    public String resolvedCategoryName() {
        if (categoryName != null && !categoryName.isBlank()) {
            return categoryName.trim();
        }
        if (category != null && category.name() != null && !category.name().isBlank()) {
            return category.name().trim();
        }
        return null;
    }
}
