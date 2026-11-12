package com.nexus.fulfillment.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;

import java.math.BigDecimal;
import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SellerInventoryItemDto(
        UUID id,
        UUID skuId,
        UUID productId,
        String sku,
        String skuCode,
        String name,
        String productName,
        String variantName,
        String category,
        String categoryName,
        String thumbnail,
        String imageUrl,
        BigDecimal displayPrice,
        int quantityOnHand,
        int quantityReserved,
        int quantityAvailable,
        int lowStockThreshold,
        int stock
) {}
