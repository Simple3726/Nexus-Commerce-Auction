package com.nexus.auction.application.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record BuyerAuctionSummaryResponse(
        UUID id,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String productName,
        String imageUrl,
        BigDecimal startingPrice,
        BigDecimal bidIncrement,
        BigDecimal currentPrice,
        BigDecimal minimumNextBid,
        int bidCount,
        AuctionStatus status,
        VisibilityType visibility,
        Instant startTime,
        Instant endTime,
        long endsInSeconds,
        long startsInSeconds,
        boolean isLeading,
        String maskedHighestBidder,
        Instant createdAt
) {
    public static BuyerAuctionSummaryResponse fromDomain(Auction a, UUID viewerId, Instant now) {
        if (a == null) {
            return null;
        }
        Instant effectiveNow = now != null ? now : Instant.now();
        long endsInSec = a.getEndTime() != null ? Math.max(0L, Duration.between(effectiveNow, a.getEndTime()).getSeconds()) : 0L;
        long startsInSec = a.getStartTime() != null ? Math.max(0L, Duration.between(effectiveNow, a.getStartTime()).getSeconds()) : 0L;
        boolean leading = viewerId != null && viewerId.equals(a.getHighestBidderId());
        String maskedBidder = a.getHighestBidderId() != null ? Bid.maskBidder(a.getHighestBidderId(), null) : null;

        return new BuyerAuctionSummaryResponse(
                a.getId(),
                a.getProductId(),
                a.getSkuId(),
                a.getSellerId(),
                a.getProductNameSnapshot(),
                a.getImageUrlSnapshot(),
                a.getStartingPrice(),
                a.getBidIncrement(),
                a.getCurrentPrice(),
                a.minimumNextBid(),
                a.getBidCount(),
                a.getStatus(),
                a.getVisibility(),
                a.getStartTime(),
                a.getEndTime(),
                endsInSec,
                startsInSec,
                leading,
                maskedBidder,
                a.getCreatedAt()
        );
    }

    // Frontend compatibility aliases
    @JsonProperty("title")
    public String title() {
        return productName;
    }

    @JsonProperty("image")
    public String image() {
        return imageUrl;
    }

    @JsonProperty("currentBid")
    public BigDecimal currentBid() {
        return currentPrice;
    }
}

