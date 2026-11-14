package com.nexus.commerce.application.dto.response;

import java.math.BigDecimal;
import java.util.UUID;

public record OrderItemResponse(
        UUID orderItemId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String productName,
        String skuCode,
        String variantName,
        String productImageUrl,
        int quantity,
        BigDecimal unitPrice,
        BigDecimal discountAmount,
        BigDecimal subtotal
) {}

