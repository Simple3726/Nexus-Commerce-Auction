package com.nexus.fulfillment.application.dto;

import java.util.UUID;

public record CatalogProductVariantCreatedEvent(
    UUID productId,
    UUID variantId,
    String sku,
    UUID sellerId,
    int initialStock,
    UUID warehouseId
) {
}

