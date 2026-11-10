package com.nexus.auction.domain.event;

import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi phiên đấu giá chuyển từ SCHEDULED sang ACTIVE (UC-AUC-02, BR-06).
 */
public record AuctionStarted(
        UUID auctionId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        BigDecimal startingPrice,
        BigDecimal bidIncrement,
        VisibilityType visibility,
        Instant startTime,
        Instant endTime,
        Instant activatedAt
) {
    public static final String TYPE = "auction.started.v1";
}
