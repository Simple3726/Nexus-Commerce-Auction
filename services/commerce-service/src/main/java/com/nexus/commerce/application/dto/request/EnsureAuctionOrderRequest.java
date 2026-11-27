package com.nexus.commerce.application.dto.request;

import com.nexus.commerce.application.dto.ShippingAddressDto;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record EnsureAuctionOrderRequest(
        @NotNull(message = "auctionId is required")
        UUID auctionId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String productName,
        String imageUrl,
        BigDecimal finalPrice,
        Instant paymentDeadlineAt,
        UUID shippingAddressId,
        ShippingAddressDto shippingAddress
) {
    public EnsureAuctionOrderRequest(
            UUID auctionId,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productName,
            String imageUrl,
            BigDecimal finalPrice,
            Instant paymentDeadlineAt
    ) {
        this(auctionId, productId, skuId, sellerId, productName, imageUrl, finalPrice, paymentDeadlineAt, null, null);
    }
}
