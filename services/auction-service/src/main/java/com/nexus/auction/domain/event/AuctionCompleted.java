package com.nexus.auction.domain.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi người thắng đã hoàn tất thanh toán đơn hàng đấu giá (order.paid.v1 -> COMPLETED).
 * Dùng để chính thức Commit tồn kho bên Fulfillment Service (BR-04, SRS 3.6.1.16).
 */
public record AuctionCompleted(
        UUID auctionId,
        UUID orderId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        UUID winnerId,
        BigDecimal finalPrice,
        String reservationId,
        Instant completedAt
) {
    public static final String TYPE = "auction.completed.v1";
}
