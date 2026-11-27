package com.nexus.commerce.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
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
    private BigDecimal carrierCost;
    private BigDecimal totalAmount;
    private String shippingAddress;
    private String shippingQuoteId;
    private String carrierCode;
    private String carrierServiceCode;
    private String trackingNumber;
    private boolean statusLockedByAdmin;
    private boolean demoSeed;
    private Instant estimatedDeliveryAt;
    private Instant paymentDeadlineAt;
    private Instant paidAt;
    private Instant cancelledAt;
    private String cancelReason;
    private Instant completedAt;
    private int version;
    private Instant createdAt;
    private Instant updatedAt;

    @Builder.Default
    private List<OrderItem> items = new ArrayList<>();

    public boolean isPayable() {
        return status == OrderStatus.PENDING_PAYMENT;
    }

    public void addItem(OrderItem item) {
        if (this.items == null) {
            this.items = new ArrayList<>();
        }
        item.setOrderId(this.orderId);
        this.items.add(item);
    }
}
