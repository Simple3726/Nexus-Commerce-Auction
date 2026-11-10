package com.nexus.auction.domain.event;

import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi phiên đấu giá mới được tạo thành công (UC-AUC-01).
 */
public record AuctionCreated(
        UUID auctionId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        BigDecimal startingPrice,
        BigDecimal bidIncrement,
        VisibilityType visibility,
        Instant startTime,
        Instant endTime,
        String reservationId,
        Instant occurredAt
) {
    public static final String TYPE = "auction.created.v1";
}
