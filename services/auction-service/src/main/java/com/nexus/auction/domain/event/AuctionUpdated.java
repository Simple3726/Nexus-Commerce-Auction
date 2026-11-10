package com.nexus.auction.domain.event;

import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi cấu hình phiên đấu giá được cập nhật trước giờ mở (UC-AUC-05, BR-05).
 */
public record AuctionUpdated(
        UUID auctionId,
        BigDecimal startingPrice,
        BigDecimal bidIncrement,
        Instant startTime,
        Instant endTime,
        VisibilityType visibility,
        Instant occurredAt
) {
    public static final String TYPE = "auction.updated.v1";
}
