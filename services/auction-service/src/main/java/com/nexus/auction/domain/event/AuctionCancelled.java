package com.nexus.auction.domain.event;

import com.nexus.auction.domain.model.AuctionStatus;
import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi phiên đấu giá bị hủy bởi Seller hoặc Admin (UC-AUC-06, BR-12).
 */
public record AuctionCancelled(
        UUID auctionId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String reservationId,
        UUID cancelledBy,
        String cancelReason,
        boolean cancelledByAdmin,
        AuctionStatus previousStatus,
        UUID winnerId,
        Instant cancelledAt
) {
    public static final String TYPE = "auction.cancelled.v1";
}
