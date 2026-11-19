package com.nexus.auction.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.math.BigDecimal;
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
