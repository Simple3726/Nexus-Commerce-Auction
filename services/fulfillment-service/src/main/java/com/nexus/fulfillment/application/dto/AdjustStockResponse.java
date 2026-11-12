package com.nexus.fulfillment.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;

import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AdjustStockResponse(
        SellerInventoryItemDto item,
        UUID skuId,
        Integer previousStock,
        Integer newStock,
        Integer change,
        Integer quantityOnHand,
        Integer quantityReserved,
        Integer quantityAvailable,
        Integer lowStockThreshold
) {}
