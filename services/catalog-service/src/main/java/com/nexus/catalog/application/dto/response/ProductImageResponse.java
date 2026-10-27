package com.nexus.catalog.application.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.catalog.infrastructure.persistence.ProductImageJpaEntity;
import java.util.UUID;

public record ProductImageResponse(
    UUID id,
    String imageUrl,
    boolean isPrimary,
    int sortOrder
) {
    @JsonProperty("url")
    public String url() {
        return imageUrl;
    }

    public static ProductImageResponse fromEntity(ProductImageJpaEntity entity) {
        return new ProductImageResponse(
            entity.getId(),
            entity.getImageUrl(),
            entity.isPrimary(),
            entity.getSortOrder() != null ? entity.getSortOrder() : 0
        );
    }
}

