package com.nexus.auction.domain.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Sự kiện phát sinh khi phiên đấu giá được gia hạn Anti-Sniping (SRS 3.5.2 / BR-10).
 */
public record AuctionExtended(
        UUID auctionId,
        Instant previousEndTime,
        Instant newEndTime,
        int extensionCount,
        Instant occurredAt
) {
    public static final String TYPE = "auction.extended.v1";
}
