package com.nexus.auction.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Payload đẩy realtime qua WebSocket (/topic/auctions/{auctionId}) khi có lượt đặt giá mới,
 * gia hạn anti-sniping, hoặc phiên đấu giá chốt/kết thúc.
 */
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AuctionRealtimeUpdate(
        String type,
        UUID auctionId,
        String status,
        BigDecimal currentPrice,
        BigDecimal minimumNextBid,
        int bidCount,
        Instant endTime,
        long endsInSeconds,
        int extensionCount,
        boolean antiSnipingExtended,
        String highestBidderMaskedName,
        LatestBidSnapshot latestBid,
        Integer uniqueBidderCount
) {
    public AuctionRealtimeUpdate(
            String type,
            UUID auctionId,
            String status,
            BigDecimal currentPrice,
            BigDecimal minimumNextBid,
            int bidCount,
            Instant endTime,
            long endsInSeconds,
            int extensionCount,
            boolean antiSnipingExtended,
            String highestBidderMaskedName,
            LatestBidSnapshot latestBid
    ) {
        this(
                type, auctionId, status, currentPrice, minimumNextBid, bidCount,
                endTime, endsInSeconds, extensionCount, antiSnipingExtended,
                highestBidderMaskedName, latestBid, null
        );
    }

    public static AuctionRealtimeUpdate forStatusChange(String type, Auction saved, Instant now) {
        Instant effectiveNow = now != null ? now : Instant.now();
        boolean isActive = saved.getStatus() == AuctionStatus.ACTIVE;
        long endsInSeconds = (isActive && saved.getEndTime() != null)
                ? Math.max(0L, Duration.between(effectiveNow, saved.getEndTime()).getSeconds())
                : 0L;
        String maskedHighestBidder = saved.getHighestBidderId() != null
                ? Bid.maskBidder(saved.getHighestBidderId(), null)
                : null;
        return new AuctionRealtimeUpdate(
                type,
                saved.getId(),
                saved.getStatus().name(),
                saved.getCurrentPrice(),
                saved.minimumNextBid(),
                saved.getBidCount(),
                saved.getEndTime(),
                endsInSeconds,
                saved.getExtensionCount(),
                false,
                maskedHighestBidder,
                null
        );
    }

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record LatestBidSnapshot(
            UUID id,
            String maskedBidderName,
            BigDecimal amount,
            Instant placedAt,
            UUID bidderId
    ) {
        public LatestBidSnapshot(UUID id, String maskedBidderName, BigDecimal amount, Instant placedAt) {
            this(id, maskedBidderName, amount, placedAt, null);
        }
    }
}
