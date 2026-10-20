package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Public product card for one Category browsing context. It deliberately exposes no category memberships. */
public record CategoryProductResponse(
        UUID id,
        UUID sellerId,
        String name,
        String description,
        ProductCondition condition,
        BigDecimal displayPrice,
        String currency,
        boolean isAuctionEnabled,
        Instant createdAt
) {
    public static CategoryProductResponse fromEntity(ProductJpaEntity entity) {
        return new CategoryProductResponse(
                entity.getId(),
                entity.getSellerId(),
                entity.getName(),
                entity.getDescription(),
                entity.getCondition(),
                entity.getDisplayPrice(),
                entity.getCurrency(),
                entity.isAuctionEnabled(),
                entity.getCreatedAt()
        );
    }
}
