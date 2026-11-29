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
        Instant createdAt,
        BigDecimal buyNowPrice,
        boolean depositRequired,
        BigDecimal depositAmount,
        String slug
) {
    public BuyerAuctionSummaryResponse(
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
            Instant createdAt,
            BigDecimal buyNowPrice,
            boolean depositRequired,
            BigDecimal depositAmount
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, currentPrice, minimumNextBid, bidCount,
                status, visibility, startTime, endTime, endsInSeconds, startsInSeconds,
                isLeading, maskedHighestBidder, createdAt, buyNowPrice, depositRequired,
                depositAmount, null
        );
    }
    public BuyerAuctionSummaryResponse(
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
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, currentPrice, minimumNextBid, bidCount,
                status, visibility, startTime, endTime, endsInSeconds, startsInSeconds,
                isLeading, maskedHighestBidder, createdAt, null, false, null
        );
    }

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
                a.getCreatedAt(),
                a.getBuyNowPrice(),
                a.isDepositRequired(),
                a.getDepositAmount(),
                a.getSlug()
        );
    }

    // Frontend compatibility aliases
    @JsonProperty("currentBid")
    public BigDecimal currentBid() {
        return currentPrice;
    }

    @JsonProperty("title")
    public String title() {
        return productName;
    }

    @JsonProperty("image")
    public String image() {
        return imageUrl;
    }

    @JsonProperty("min_next_bid")
    public BigDecimal minNextBid() {
        return minimumNextBid;
    }

    @JsonProperty("ends_in_ms")
    public long endsInMs() {
        return endsInSeconds * 1000L;
    }

    @JsonProperty("is_winning")
    public boolean isWinning() {
        return isLeading;
    }
}
