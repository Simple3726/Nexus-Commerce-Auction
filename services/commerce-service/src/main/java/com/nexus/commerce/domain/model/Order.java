package com.nexus.commerce.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Order {

    private UUID orderId;
    private String orderNumber;
    private String idempotencyKey;
    private String source; // CART | AUCTION
    private UUID checkoutId;
    private UUID userId;
    private UUID auctionId;
    @Builder.Default
    private OrderStatus status = OrderStatus.PENDING_PAYMENT;
    @Builder.Default
    private String currency = "VND";
    private BigDecimal subtotal;
    private BigDecimal taxAmount;
    private BigDecimal discountAmount;
    private BigDecimal shippingFee;
    private BigDecimal totalAmount;
    private String shippingAddress;
    private Instant paymentDeadlineAt;
    private Instant paidAt;
    private Instant cancelledAt;
    private String cancelReason;
    private Instant completedAt;
    private int version;
    private Instant createdAt;
    private Instant updatedAt;

    public boolean isPayable() {
        return status == OrderStatus.PENDING_PAYMENT;
    }
}
