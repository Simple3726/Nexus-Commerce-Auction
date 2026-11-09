package com.nexus.auction.domain.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Sự kiện báo người giữ giá cao nhất trước đó vừa bị vượt giá (SRS 3.5.3.9 / BR-11).
 */
public record BidOutbid(
        UUID auctionId,
        UUID previousHighestBidderId,
        UUID newHighestBidderId,
        BigDecimal newAmount,
        Instant occurredAt
) {
    public static final String TYPE = "auction.bid.outbid.v1";
}
