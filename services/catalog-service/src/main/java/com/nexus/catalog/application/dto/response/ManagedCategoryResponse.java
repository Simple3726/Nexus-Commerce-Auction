package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.CategoryScope;
import java.util.UUID;

/** Result of an internal category-management command; it is not a REST DTO yet. */
public record ManagedCategoryResponse(
        UUID id,
        String name,
        UUID parentId,
        int level,
        CategoryScope scope,
        UUID sellerId,
        String status,
        StoreCategoryMappingResponse mapping
) {
}
