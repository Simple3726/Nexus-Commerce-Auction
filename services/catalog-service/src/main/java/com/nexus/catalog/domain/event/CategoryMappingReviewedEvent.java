package com.nexus.catalog.domain.event;

import java.time.Instant;
import java.util.UUID;

public record CategoryMappingReviewedEvent(
        UUID eventId,
        String eventType,
        Instant occurredAt,
        UUID mappingRequestId,
        UUID storeCategoryId,
        UUID globalCategoryId,
        UUID sellerId,
        String status,
        UUID reviewedBy,
        Instant reviewedAt,
        String reviewReason,
        String storeCategoryName,
        String globalCategoryName
) {
    public CategoryMappingReviewedEvent(
            UUID eventId,
            String eventType,
            Instant occurredAt,
            UUID mappingRequestId,
            UUID storeCategoryId,
            UUID globalCategoryId,
            UUID sellerId,
            String status,
            UUID reviewedBy,
            Instant reviewedAt,
            String reviewReason
    ) {
        this(
                eventId,
                eventType,
                occurredAt,
                mappingRequestId,
                storeCategoryId,
                globalCategoryId,
                sellerId,
                status,
                reviewedBy,
                reviewedAt,
                reviewReason,
                null,
                null
        );
    }
}
