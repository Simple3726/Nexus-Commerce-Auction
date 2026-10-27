package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.time.Instant;
import java.util.UUID;

/** Internal representation of a STORE Category's current GLOBAL mapping. */
public record StoreCategoryMappingResponse(
        UUID storeCategoryId,
        UUID globalCategoryId,
        StoreCategoryGlobalMappingStatus status,
        UUID requestedBy,
        Instant requestedAt,
        UUID reviewedBy,
        Instant reviewedAt,
        String reviewReason,
        Long version,
        UUID currentRequestId
) {
    public StoreCategoryMappingResponse(
            UUID storeCategoryId,
            UUID globalCategoryId,
            StoreCategoryGlobalMappingStatus status,
            UUID requestedBy,
            Instant requestedAt,
            UUID reviewedBy,
            Instant reviewedAt,
            String reviewReason,
            Long version
    ) {
        this(storeCategoryId, globalCategoryId, status, requestedBy, requestedAt, reviewedBy, reviewedAt, reviewReason, version, null);
    }
}
