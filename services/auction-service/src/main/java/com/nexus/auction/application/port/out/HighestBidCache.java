package com.nexus.auction.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public interface HighestBidCache {
    void put(UUID auctionId, BigDecimal amount, UUID bidderId);
}
