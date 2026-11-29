package com.nexus.commerce.infrastructure.client.catalog.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;
import java.util.Comparator;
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
        CatalogCategoryBriefDto category,
        String imageUrl,
        List<CatalogImageDto> images
) {
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CatalogCategoryBriefDto(
            UUID id,
            String name
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CatalogImageDto(
            UUID id,
            String imageUrl,
            String url,
            Boolean isPrimary,
            Integer sortOrder
    ) {
        public String resolvedUrl() {
            if (imageUrl != null && !imageUrl.isBlank()) {
                return stripUrlFragment(imageUrl);
            }
            if (url != null && !url.isBlank()) {
                return stripUrlFragment(url);
            }
            return null;
        }
    }

    public static String stripUrlFragment(String rawUrl) {
        if (rawUrl == null) {
            return null;
        }
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        int hashIndex = trimmed.indexOf('#');
        String clean = hashIndex >= 0 ? trimmed.substring(0, hashIndex).trim() : trimmed;
        return clean.isEmpty() ? null : clean;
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
            UUID categoryId,
            String categoryName,
            CatalogCategoryBriefDto category
    ) {
        this(id, sellerId, status, name, displayPrice, location, beds, baths, area,
                realEstateCategory, agentName, agentPhone, configuredTimeSlots,
                categoryId, categoryName, category, null, null);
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

    public String resolvedPrimaryImageUrl() {
        if (images != null && !images.isEmpty()) {
            for (CatalogImageDto img : images) {
                if (img != null && Boolean.TRUE.equals(img.isPrimary())) {
                    String resolved = img.resolvedUrl();
                    if (resolved != null) {
                        return resolved;
                    }
                }
            }
            return images.stream()
                    .filter(java.util.Objects::nonNull)
                    .sorted(Comparator.comparing(CatalogImageDto::sortOrder, Comparator.nullsLast(Integer::compareTo)))
                    .map(CatalogImageDto::resolvedUrl)
                    .filter(java.util.Objects::nonNull)
                    .findFirst()
                    .orElse(stripUrlFragment(imageUrl));
        }
        return stripUrlFragment(imageUrl);
    }
}
