package com.nexus.auction.domain.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi phiên đấu giá kết thúc có người thắng hợp lệ (UC-AUC-04, BR-13, SRS 3.5.3.4).
 * auction-service chỉ phát sự kiện này qua Outbox; commerce-service lắng nghe và tự tạo Order PENDING_PAYMENT.
 */
public record AuctionSettled(
        UUID auctionId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        UUID winnerId,
        BigDecimal finalPrice,
        int bidCount,
        String productNameSnapshot,
        String imageUrlSnapshot,
        String reservationId,
        Instant settledAt,
        Instant paymentDeadlineAt
) {
    public static final String TYPE = "auction.settled.v1";
}
