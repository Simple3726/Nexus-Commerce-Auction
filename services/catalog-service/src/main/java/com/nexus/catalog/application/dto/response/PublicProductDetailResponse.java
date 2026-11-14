package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Public Product Detail projection with primary category context.
 */
public record PublicProductDetailResponse(
        UUID id,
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
        List<ProductImageResponse> images,
        CategoryBriefResponse category
) {
    public PublicProductDetailResponse(
            UUID id,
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
            List<ProductImageResponse> images
    ) {
        this(id, sellerId, name, description, condition, displayPrice, currency, isAuctionEnabled,
                status, version, createdAt, updatedAt, images, null);
    }

    public PublicProductDetailResponse(
            UUID id,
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
        this(id, sellerId, name, description, condition, displayPrice, currency, isAuctionEnabled,
                status, version, createdAt, updatedAt, List.of(), null);
    }

    public static PublicProductDetailResponse fromEntity(ProductJpaEntity entity) {
        return fromEntity(entity, List.of(), null);
    }

    public static PublicProductDetailResponse fromEntity(ProductJpaEntity entity, List<ProductImageResponse> images) {
        return fromEntity(entity, images, null);
    }

    public static PublicProductDetailResponse fromEntity(
            ProductJpaEntity entity,
            List<ProductImageResponse> images,
            CategoryBriefResponse category
    ) {
        return new PublicProductDetailResponse(
                entity.getId(),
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
                images != null ? List.copyOf(images) : List.of(),
                category
        );
    }
}
