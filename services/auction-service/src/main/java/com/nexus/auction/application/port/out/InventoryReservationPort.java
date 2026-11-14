package com.nexus.auction.application.port.out;

import java.util.UUID;

/**
 * Port kết nối tới Fulfillment Service để giữ kho (reserve) và nhả kho (release) cho phiên đấu giá.
 */
public interface InventoryReservationPort {

    record ReservationResult(
            String reservationId,
            boolean success,
            String message
    ) {}

    ReservationResult reserveInventory(
            UUID skuId,
            UUID auctionId,
            int quantity,
            long ttlSeconds
    );

    void releaseReservation(
            String reservationId,
            UUID skuId,
            UUID auctionId,
            String reason
    );
}
