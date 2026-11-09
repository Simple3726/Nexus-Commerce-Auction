package com.nexus.auction.domain.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi phiên đấu giá kết thúc mà không có lượt đặt giá hợp lệ nào (UC-AUC-04 1-AF, BR-13).
 * Dùng để giải phóng tồn kho (ReleaseInventory) bên Fulfillment Service.
 */
public record AuctionFailed(
        UUID auctionId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String reservationId,
        Instant failedAt
) {
    public static final String TYPE = "auction.failed.v1";
}
