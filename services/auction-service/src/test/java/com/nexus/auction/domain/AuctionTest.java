package com.nexus.auction.domain;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AuctionTest {
    private final Instant now = Instant.parse("2026-10-06T10:00:00Z");

    private Auction active() {
        return new Auction(UUID.randomUUID(), UUID.randomUUID(), AuctionStatus.ACTIVE, new BigDecimal("100"),
                new BigDecimal("10"), new BigDecimal("100"), null, now.minusSeconds(60), now.plusSeconds(3600), 0);
    }

    @Test void firstBidMustReachStartingPrice() {
        assertThrows(BusinessException.class, () -> active().placeBid(UUID.randomUUID(), new BigDecimal("50"), now));
    }

    @Test void validBidUpdatesHighestBidder() {
        var a = active();
        var bidder = UUID.randomUUID();
        a.placeBid(bidder, new BigDecimal("100"), now);
        assertEquals(bidder, a.getHighestBidderId());
        assertEquals(new BigDecimal("110"), a.minimumNextBid());
    }

    @Test void sellerCannotBid() {
        var a = active();
        assertThrows(BusinessException.class, () -> a.placeBid(a.getSellerId(), new BigDecimal("200"), now));
    }
}
