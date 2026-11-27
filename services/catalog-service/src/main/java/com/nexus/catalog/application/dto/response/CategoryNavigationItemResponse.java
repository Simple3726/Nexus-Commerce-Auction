package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import java.util.UUID;

public record CategoryNavigationItemResponse(
        UUID id,
        UUID parentId,
        String name,
        Integer level,
        CategoryScope scope,
        UUID sellerId,
        String slug
) {
    public CategoryNavigationItemResponse(
            UUID id,
            UUID parentId,
            String name,
            Integer level,
            CategoryScope scope,
            UUID sellerId
    ) {
        this(id, parentId, name, level, scope, sellerId, null);
    }

    public static CategoryNavigationItemResponse fromEntity(CategoryJpaEntity entity) {
        return new CategoryNavigationItemResponse(
                entity.getId(),
                entity.getParentId(),
                entity.getName(),
                entity.getLevel(),
                entity.getScope(),
                entity.getSellerId(),
                entity.getSlug()
        );
    }
}
