package com.nexus.catalog.interfaces.rest.dto;

import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.time.Instant;
import java.util.UUID;

public record SellerCategoryResponse(
        UUID id,
        UUID storeCategoryId,
        String name,
        UUID parentId,
        Integer level,
        UUID globalCategoryId,
        String globalCategoryName,
        UUID mappingRequestId,
        StoreCategoryGlobalMappingStatus mappingStatus,
        StoreCategoryGlobalMappingStatus status,
        String reviewReason,
        Instant reviewedAt,
        UUID reviewedBy,
        long productCount,
        String description,
        Instant createdAt
) {
}
