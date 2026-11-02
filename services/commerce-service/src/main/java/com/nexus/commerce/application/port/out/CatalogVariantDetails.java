package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public record CatalogVariantDetails(
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String sku,
        BigDecimal price,
        String currency,
        String productStatus,
        String variantStatus
) {}
