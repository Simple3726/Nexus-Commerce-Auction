package com.nexus.catalog.interfaces.rest.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AdminCategoryMappingResponse(
        UUID mappingRequestId,
        UUID storeCategoryId,
        UUID globalCategoryId,
        String name,
        String slug,
        String globalCategoryName,
        Integer globalCategoryLevel,
        String description,
        List<String> suggestedTypes,
        UUID sellerId,
        String sellerName,
        StoreCategoryGlobalMappingStatus status,
        Instant requestedAt,
        String requestReason,
        UUID reviewedBy,
        Instant reviewedAt,
        String reviewReason
) {
    @JsonProperty("id")
    public UUID id() {
        return mappingRequestId;
    }

    @JsonProperty("storeCategoryName")
    public String storeCategoryName() {
        return name;
    }
}
