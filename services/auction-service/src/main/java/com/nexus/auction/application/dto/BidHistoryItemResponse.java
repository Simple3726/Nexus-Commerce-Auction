package com.nexus.auction.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record BidHistoryItemResponse(
        UUID id,
        UUID auctionId,
        BigDecimal amount,
        BidStatus status,
        String maskedBidderName,
        boolean isMine,
        boolean isWinning,
        Instant placedAt
) {
    public static BidHistoryItemResponse fromDomain(Bid b, UUID viewerId) {
        if (b == null) {
            return null;
        }
        boolean isMine = viewerId != null && viewerId.equals(b.bidderId());
        boolean isWinning = b.status() == BidStatus.WINNING || b.status() == BidStatus.WON;
        String masked = (b.maskedBidderName() != null && !b.maskedBidderName().isBlank())
                ? b.maskedBidderName()
                : Bid.maskBidder(b.bidderId(), null);

        return new BidHistoryItemResponse(
                b.id(),
                b.auctionId(),
                b.amount(),
                b.status(),
                masked,
                isMine,
                isWinning,
                b.placedAt()
        );
    }
}

