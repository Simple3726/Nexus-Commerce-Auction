package com.nexus.auction.domain.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Domain event phát sinh khi người thắng không thanh toán trong thời hạn 24h hoặc chủ động hủy đơn (UC-AUC-04 1-EF, BR-14).
 * Hệ thống chuyển thẳng phiên sang UNPAID (không đôn người về nhì), hủy Order bên Commerce,
 * giải phóng tồn kho bên Fulfillment và trừ điểm uy tín của Winner bên User Service.
 */
public record AuctionPaymentTimeout(
        UUID auctionId,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        UUID winnerId,
        BigDecimal finalPrice,
        String reservationId,
        Instant paymentDeadlineAt,
        Instant timedOutAt
) {
    public static final String TYPE = "auction.payment.timeout.v1";
}
