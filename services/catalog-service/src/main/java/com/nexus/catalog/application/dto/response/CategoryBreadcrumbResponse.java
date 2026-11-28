package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import java.util.UUID;

public record CategoryBreadcrumbResponse(
        UUID id,
        String name,
        Integer level,
        String slug
) {
    public CategoryBreadcrumbResponse(UUID id, String name, Integer level) {
        this(id, name, level, null);
    }

    public static CategoryBreadcrumbResponse fromEntity(CategoryJpaEntity entity) {
        return new CategoryBreadcrumbResponse(entity.getId(), entity.getName(), entity.getLevel(), entity.getSlug());
    }
}
