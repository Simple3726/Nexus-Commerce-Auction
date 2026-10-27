package com.nexus.catalog.interfaces.rest.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.time.Instant;
import java.util.UUID;

/**
 * Terminal review response returned to an administrator following
 * approval (F35) or rejection (F36) of a Category Mapping Request.
 */
public record AdminCategoryMappingReviewResponse(
        UUID mappingRequestId,
        UUID storeCategoryId,
        UUID globalCategoryId,
        StoreCategoryGlobalMappingStatus status,
        UUID reviewedBy,
        Instant reviewedAt,
        String reviewReason
) {
    @JsonProperty("id")
    public UUID id() {
        return mappingRequestId;
    }

    @JsonProperty("currentRequestId")
    public UUID currentRequestId() {
        return mappingRequestId;
    }
}
