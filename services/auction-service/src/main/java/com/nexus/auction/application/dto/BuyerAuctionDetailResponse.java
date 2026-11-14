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
import java.util.Collections;
import java.util.List;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record BuyerAuctionDetailResponse(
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
        Instant originalEndTime,
        int extensionCount,
        int maxExtensions,
        long endsInSeconds,
        long startsInSeconds,
        boolean isLeading,
        boolean isParticipating,
        String maskedHighestBidder,
        List<BidHistoryItemResponse> recentBids,
        Instant createdAt,
        @JsonProperty("inspection_certificate")
        InspectionCertificateDto inspectionCertificate
) {
    /**
     * Constructor 25 tham số tương thích ngược với các test hiện hữu.
     */
    public BuyerAuctionDetailResponse(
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
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            long endsInSeconds,
            long startsInSeconds,
            boolean isLeading,
            boolean isParticipating,
            String maskedHighestBidder,
            List<BidHistoryItemResponse> recentBids,
            Instant createdAt
    ) {
        this(
                id,
                productId,
                skuId,
                sellerId,
                productName,
                imageUrl,
                startingPrice,
                bidIncrement,
                currentPrice,
                minimumNextBid,
                bidCount,
                status,
                visibility,
                startTime,
                endTime,
                originalEndTime,
                extensionCount,
                maxExtensions,
                endsInSeconds,
                startsInSeconds,
                isLeading,
                isParticipating,
                maskedHighestBidder,
                recentBids,
                createdAt,
                null
        );
    }

    public static BuyerAuctionDetailResponse fromDomain(
            Auction a,
            UUID viewerId,
            boolean isParticipating,
            List<BidHistoryItemResponse> recentBids,
            Instant now
    ) {
        if (a == null) {
            return null;
        }
        Instant effectiveNow = now != null ? now : Instant.now();
        long endsInSec = a.getEndTime() != null ? Math.max(0L, Duration.between(effectiveNow, a.getEndTime()).getSeconds()) : 0L;
        long startsInSec = a.getStartTime() != null ? Math.max(0L, Duration.between(effectiveNow, a.getStartTime()).getSeconds()) : 0L;
        boolean leading = viewerId != null && viewerId.equals(a.getHighestBidderId());
        String maskedBidder = a.getHighestBidderId() != null ? Bid.maskBidder(a.getHighestBidderId(), null) : null;
        List<BidHistoryItemResponse> bids = recentBids != null ? recentBids : Collections.emptyList();

        return new BuyerAuctionDetailResponse(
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
                a.getOriginalEndTime(),
                a.getExtensionCount(),
                a.getMaxExtensions() != null ? a.getMaxExtensions() : 2,
                endsInSec,
                startsInSec,
                leading,
                isParticipating,
                maskedBidder,
                bids,
                a.getCreatedAt(),
                InspectionCertificateDto.fromDomain(a.getCertificate())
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

    @JsonProperty("currentHighestBid")
    public BigDecimal currentHighestBid() {
        return currentPrice;
    }

    @JsonProperty("minimumBidIncrement")
    public BigDecimal minimumBidIncrement() {
        return bidIncrement;
    }
}
