package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.CategoryScope;
import java.util.List;
import java.util.UUID;

public record CategoryDetailResponse(
        UUID id,
        UUID parentId,
        String name,
        Integer level,
        CategoryScope scope,
        UUID sellerId,
        List<CategoryBreadcrumbResponse> breadcrumbs,
        String slug
) {
    public CategoryDetailResponse(
            UUID id,
            UUID parentId,
            String name,
            Integer level,
            CategoryScope scope,
            UUID sellerId,
            List<CategoryBreadcrumbResponse> breadcrumbs
    ) {
        this(id, parentId, name, level, scope, sellerId, breadcrumbs, null);
    }
}
