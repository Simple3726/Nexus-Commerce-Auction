package com.nexus.auction.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record UserBidItemResponse(
        UUID id,
        UUID auctionId,
        BigDecimal amount,
        BidStatus status,
        boolean isWinning,
        boolean isMine,
        Instant placedAt,
        String productName,
        String imageUrl,
        AuctionStatus auctionStatus,
        BigDecimal currentPrice,
        Instant endTime,
        UUID winnerId,
        BigDecimal finalPrice,
        Instant paymentDeadlineAt,
        PaymentStatus paymentStatus,
        String auctionSlug
) {
    public UserBidItemResponse(
            UUID id,
            UUID auctionId,
            BigDecimal amount,
            BidStatus status,
            boolean isWinning,
            boolean isMine,
            Instant placedAt,
            String productName,
            String imageUrl,
            AuctionStatus auctionStatus,
            BigDecimal currentPrice,
            Instant endTime,
            UUID winnerId,
            BigDecimal finalPrice,
            Instant paymentDeadlineAt,
            PaymentStatus paymentStatus
    ) {
        this(
                id, auctionId, amount, status, isWinning, isMine, placedAt,
                productName, imageUrl, auctionStatus, currentPrice, endTime,
                winnerId, finalPrice, paymentDeadlineAt, paymentStatus, null
        );
    }
    public static UserBidItemResponse fromDomain(Bid bid, Auction auction) {
        if (bid == null) {
            return null;
        }
        boolean winning = bid.status() == BidStatus.WINNING || bid.status() == BidStatus.WON;

        String productName = auction != null ? auction.getProductNameSnapshot() : null;
        String imageUrl = auction != null ? auction.getImageUrlSnapshot() : null;
        AuctionStatus auctionStatus = auction != null ? auction.getStatus() : null;
        BigDecimal currentPrice = auction != null ? auction.getCurrentPrice() : null;
        Instant endTime = auction != null ? auction.getEndTime() : null;
        UUID winnerId = auction != null ? auction.getWinnerId() : null;
        BigDecimal finalPrice = auction != null ? auction.getFinalPrice() : null;
        Instant paymentDeadlineAt = auction != null ? auction.getPaymentDeadlineAt() : null;
        PaymentStatus paymentStatus = auction != null ? auction.getPaymentStatus() : null;
        String auctionSlug = auction != null ? auction.getSlug() : null;

        return new UserBidItemResponse(
                bid.id(),
                bid.auctionId(),
                bid.amount(),
                bid.status(),
                winning,
                true,
                bid.placedAt(),
                productName,
                imageUrl,
                auctionStatus,
                currentPrice,
                endTime,
                winnerId,
                finalPrice,
                paymentDeadlineAt,
                paymentStatus,
                auctionSlug
        );
    }
}

