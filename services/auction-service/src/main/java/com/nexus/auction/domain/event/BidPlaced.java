package com.nexus.auction.domain.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi có lượt đặt giá mới hợp lệ (SRS 3.5.2.4, 3.5.3.9 / BR-10, BR-11).
 */
public record BidPlaced(
        UUID auctionId,
        UUID bidderId,
        UUID previousBidderId,
        BigDecimal amount,
        Instant occurredAt,
        boolean antiSnipingExtended,
        Instant endTime,
        int extensionCount,
        String auctionTitle
) {
    public static final String TYPE = "auction.bid.placed.v1";

    public BidPlaced(UUID auctionId, UUID bidderId, UUID previousBidderId, BigDecimal amount, Instant occurredAt) {
        this(auctionId, bidderId, previousBidderId, amount, occurredAt, false, null, 0, null);
    }

    public BidPlaced(
            UUID auctionId,
            UUID bidderId,
            UUID previousBidderId,
            BigDecimal amount,
            Instant occurredAt,
            boolean antiSnipingExtended,
            Instant endTime,
            int extensionCount
    ) {
        this(auctionId, bidderId, previousBidderId, amount, occurredAt, antiSnipingExtended, endTime, extensionCount, null);
    }
}
