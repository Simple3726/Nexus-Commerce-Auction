package com.nexus.auction.domain.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Domain event -> Notification Service nhận để gửi "outbid" (SCRUM-42). */
public record BidPlaced(UUID auctionId, UUID bidderId, UUID previousBidderId, BigDecimal amount, Instant occurredAt) {
    public static final String TYPE = "auction.bid.placed";
}
