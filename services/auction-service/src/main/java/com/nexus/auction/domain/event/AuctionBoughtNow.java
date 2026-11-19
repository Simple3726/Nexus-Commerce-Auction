package com.nexus.auction.domain.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi phiên đấu giá được mua ngay (Buy Now).
 */
public record AuctionBoughtNow(
        UUID auctionId,
        UUID buyerId,
        UUID sellerId,
        BigDecimal buyNowPrice,
        Instant boughtAt
) {
    public static final String TYPE = "auction.bought_now.v1";
}
