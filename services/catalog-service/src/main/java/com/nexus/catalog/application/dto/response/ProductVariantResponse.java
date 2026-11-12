package com.nexus.catalog.application.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.nexus.catalog.infrastructure.persistence.ProductVariantJpaEntity;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Variant view. {@code initialStock} is only echoed back on creation responses (it is not
 * stored in catalog-service); live stock must be read from fulfillment-service.
 */
public record ProductVariantResponse(
    UUID id,
    UUID productId,
    String sku,
    String variantName,
    BigDecimal price,
    String status,
    @JsonInclude(JsonInclude.Include.NON_NULL)
    Integer initialStock,
    List<VariantAttributeResponse> attributes,
    Instant createdAt,
    Instant updatedAt
) {
    public static ProductVariantResponse fromEntity(
            ProductVariantJpaEntity entity,
            List<VariantAttributeResponse> attributes,
            Integer initialStock
    ) {
        Integer resolvedStock = initialStock != null ? initialStock : entity.getStockQuantity();
        return new ProductVariantResponse(
                entity.getId(),
                entity.getProductId(),
                entity.getSku(),
                entity.getVariantName(),
                entity.getPrice(),
                entity.getStatus(),
                resolvedStock,
                attributes != null ? List.copyOf(attributes) : List.of(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}

