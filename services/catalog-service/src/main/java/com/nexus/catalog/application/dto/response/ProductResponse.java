package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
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
    Instant updatedAt,
    List<UUID> categoryIds,
    List<ProductImageResponse> images
) {
    public ProductResponse(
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
            Instant updatedAt,
            List<UUID> categoryIds
    ) {
        this(id, categoryId, sellerId, name, description, condition, displayPrice, currency, isAuctionEnabled,
                status, version, createdAt, updatedAt, categoryIds, List.of());
    }

    public ProductResponse(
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
        this(id, categoryId, sellerId, name, description, condition, displayPrice, currency, isAuctionEnabled,
                status, version, createdAt, updatedAt, List.of(categoryId), List.of());
    }

    public static ProductResponse fromEntity(ProductJpaEntity entity) {
        return fromEntity(entity, List.of(entity.getCategoryId()), List.of());
    }

    public static ProductResponse fromEntity(ProductJpaEntity entity, List<UUID> categoryIds) {
        return fromEntity(entity, categoryIds, List.of());
    }

    public static ProductResponse fromEntity(ProductJpaEntity entity, List<UUID> categoryIds, List<ProductImageResponse> images) {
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
            entity.getUpdatedAt(),
            categoryIds != null ? List.copyOf(categoryIds) : List.of(),
            images != null ? List.copyOf(images) : List.of()
        );
    }
}
