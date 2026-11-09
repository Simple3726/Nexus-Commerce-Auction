package com.nexus.auction.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

/**
 * Domain model cho một lượt đặt giá (Bid) kèm trạng thái BidStatus và maskedBidderName (BR-08, BR-11).
 */
public record Bid(
        UUID id,
        UUID auctionId,
        UUID bidderId,
        BigDecimal amount,
        BidStatus status,
        String idempotencyKey,
        String maskedBidderName,
        Instant placedAt
) {
    public Bid {
        if (status == null) {
            status = BidStatus.WINNING;
        }
        if (maskedBidderName == null || maskedBidderName.isBlank()) {
            maskedBidderName = maskBidder(bidderId, null);
        }
    }

    public Bid(UUID id, UUID auctionId, UUID bidderId, BigDecimal amount, String idempotencyKey, Instant placedAt) {
        this(id, auctionId, bidderId, amount, BidStatus.WINNING, idempotencyKey, maskBidder(bidderId, null), placedAt);
    }

    public Bid withStatus(BidStatus newStatus) {
        return new Bid(id, auctionId, bidderId, amount, newStatus, idempotencyKey, maskedBidderName, placedAt);
    }

    /**
     * BR-08: Bảo mật danh tính chống trùng (Bidder Masking) kèm hậu tố ngắn từ bidderId (VD: T***P #4f2a).
     */
    public static String maskBidder(UUID bidderId, String rawName) {
        String idStr = bidderId != null ? bidderId.toString().replace("-", "") : "00000000";
        String suffix = idStr.length() >= 4
                ? idStr.substring(idStr.length() - 4).toLowerCase(Locale.ROOT)
                : idStr.toLowerCase(Locale.ROOT);

        if (rawName != null) {
            String trimmed = rawName.trim();
            if (trimmed.length() >= 2) {
                char first = Character.toUpperCase(trimmed.charAt(0));
                char last = Character.toUpperCase(trimmed.charAt(trimmed.length() - 1));
                return first + "***" + last + " #" + suffix;
            } else if (trimmed.length() == 1) {
                char first = Character.toUpperCase(trimmed.charAt(0));
                return first + "***" + first + " #" + suffix;
            }
        }

        char first = Character.toUpperCase(idStr.charAt(0));
        char last = Character.toUpperCase(idStr.charAt(Math.min(3, idStr.length() - 1)));
        return first + "***" + last + " #" + suffix;
    }
}
