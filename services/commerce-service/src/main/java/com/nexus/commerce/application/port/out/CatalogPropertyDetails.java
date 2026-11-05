package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;

public record CatalogPropertyDetails(
        String propertyId,
        String title,
        BigDecimal price,
        String location,
        Integer beds,
        Integer baths,
        String area,
        String status,
        Boolean realEstateCategory
) {
    public boolean isAvailable() {
        return "ACTIVE".equalsIgnoreCase(status) || "AVAILABLE".equalsIgnoreCase(status);
    }
}

