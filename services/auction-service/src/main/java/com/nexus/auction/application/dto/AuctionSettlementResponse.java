package com.nexus.auction.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AuctionSettlementResponse(
        UUID auctionId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String productName,
        String imageUrl,
        AuctionStatus status,
        VisibilityType visibility,
        BigDecimal finalPrice,
        UUID winnerId,
        String maskedWinnerName,
        boolean isWinner,
        int bidCount,
        Instant settledAt,
        Instant paymentDeadlineAt,
        PaymentStatus paymentStatus
) {
    public static AuctionSettlementResponse fromDomain(
            Auction a,
            UUID viewerId,
            boolean isAdmin,
            String maskedWinnerName
    ) {
        if (a == null) {
            return null;
        }
        boolean isWinner = viewerId != null && viewerId.equals(a.getWinnerId());
        boolean canSeePrivate = isWinner || isAdmin || (viewerId != null && viewerId.equals(a.getSellerId()));
        String resolvedMask = (maskedWinnerName != null && !maskedWinnerName.isBlank())
                ? maskedWinnerName
                : (a.getWinnerId() != null ? Bid.maskBidder(a.getWinnerId(), null) : null);

        return new AuctionSettlementResponse(
                a.getId(),
                a.getProductId(),
                a.getSkuId(),
                a.getSellerId(),
                a.getProductNameSnapshot(),
                a.getImageUrlSnapshot(),
                a.getStatus(),
                a.getVisibility(),
                a.getFinalPrice(),
                canSeePrivate ? a.getWinnerId() : null,
                resolvedMask,
                isWinner,
                a.getBidCount(),
                a.getSettledAt(),
                canSeePrivate ? a.getPaymentDeadlineAt() : null,
                a.getPaymentStatus()
        );
    }
}

