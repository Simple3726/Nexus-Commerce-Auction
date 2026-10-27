package com.nexus.catalog.interfaces.rest.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.time.Instant;
import java.util.UUID;

/** Terminal mapping state returned after a successful ADMIN review. */
public record StoreCategoryMappingReviewResponse(
        UUID storeCategoryId,
        UUID globalCategoryId,
        StoreCategoryGlobalMappingStatus status,
        UUID currentRequestId,
        Instant reviewedAt,
        UUID reviewedBy,
        String reviewReason
) {
    public StoreCategoryMappingReviewResponse(
            UUID storeCategoryId,
            UUID globalCategoryId,
            StoreCategoryGlobalMappingStatus status
    ) {
        this(storeCategoryId, globalCategoryId, status, null, null, null, null);
    }

    @JsonProperty("mappingRequestId")
    public UUID mappingRequestId() {
        return currentRequestId;
    }
}
