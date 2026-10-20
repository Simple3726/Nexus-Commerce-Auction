package com.nexus.catalog.interfaces.rest.dto;

import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import java.util.UUID;

/** Public command result without mapping-review audit identities or notes. */
public record ManagedCategoryRestResponse(
        UUID id,
        String name,
        UUID parentId,
        int level,
        CategoryScope scope,
        UUID sellerId,
        String status,
        CategoryMappingStatusResponse mapping
) {
    public record CategoryMappingStatusResponse(
            UUID storeCategoryId,
            UUID globalCategoryId,
            StoreCategoryGlobalMappingStatus status
    ) {
    }
}
