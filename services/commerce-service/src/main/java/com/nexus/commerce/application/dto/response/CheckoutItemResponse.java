package com.nexus.commerce.application.dto.response;

import java.math.BigDecimal;
import java.util.UUID;

public record CheckoutItemResponse(
        UUID checkoutItemId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String productName,
        String skuCode,
        String variantName,
        int quantity,
        BigDecimal unitPrice,
        BigDecimal subtotal
) {}

