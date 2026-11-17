package com.nexus.commerce.application.dto.request;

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
        Instant paymentDeadlineAt
) {}
