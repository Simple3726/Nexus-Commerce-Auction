package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record ProductResponse(
    UUID id,
    UUID categoryId,
    UUID sellerId,
    String name,
    String description,
    ProductCondition condition,
    BigDecimal displayPrice,
    String currency,
    boolean isAuctionEnabled,
    ProductStatus status,
    Long version,
    Instant createdAt,
    Instant updatedAt
) {
    public static ProductResponse fromEntity(ProductJpaEntity entity) {
        return new ProductResponse(
            entity.getId(),
            entity.getCategoryId(),
            entity.getSellerId(),
            entity.getName(),
            entity.getDescription(),
            entity.getCondition(),
            entity.getDisplayPrice(),
            entity.getCurrency(),
            entity.isAuctionEnabled(),
            entity.getStatus(),
            entity.getVersion(),
            entity.getCreatedAt(),
            entity.getUpdatedAt()
        );
    }
}
