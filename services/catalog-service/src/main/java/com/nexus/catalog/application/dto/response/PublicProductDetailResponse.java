package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Public Product Detail projection. Category membership data belongs only to
 * management responses because one public Product can have hidden or
 * context-specific memberships.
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
        Instant updatedAt
) {
    public static PublicProductDetailResponse fromEntity(ProductJpaEntity entity) {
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
                entity.getUpdatedAt()
        );
    }
}
