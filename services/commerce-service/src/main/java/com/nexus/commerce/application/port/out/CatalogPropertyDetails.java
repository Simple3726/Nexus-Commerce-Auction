package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record CatalogPropertyDetails(
        String propertyId,
        String title,
        BigDecimal price,
        String location,
        Integer beds,
        Integer baths,
        String area,
        String status,
        Boolean realEstateCategory,
        UUID sellerId,
        String agentName,
        String agentPhone,
        List<String> configuredTimeSlots
) {
    public CatalogPropertyDetails(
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
        this(
                propertyId,
                title,
                price,
                location,
                beds,
                baths,
                area,
                status,
                realEstateCategory,
                null,
                null,
                null,
                null
        );
    }

    public boolean isAvailable() {
        return "ACTIVE".equalsIgnoreCase(status) || "AVAILABLE".equalsIgnoreCase(status);
    }
}
