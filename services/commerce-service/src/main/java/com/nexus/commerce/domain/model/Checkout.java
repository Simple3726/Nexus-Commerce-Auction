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
public class Checkout {

    private UUID checkoutId;
    private UUID cartId;
    private UUID userId;
    private UUID couponId;
    private String idempotencyKey;

    @Builder.Default
    private CheckoutStatus status = CheckoutStatus.STARTED;

    private Instant expiresAt;

    @Builder.Default
    private String currency = "VND";

    @Builder.Default
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Builder.Default
    private BigDecimal taxAmount = BigDecimal.ZERO;

    @Builder.Default
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Builder.Default
    private BigDecimal shippingFee = BigDecimal.ZERO;

    @Builder.Default
    private BigDecimal totalAmount = BigDecimal.ZERO;

    private String shippingAddress;
    private String paymentMethod;
    private String shippingQuoteId;
    private String carrierCode;
    private String carrierServiceCode;
    private BigDecimal carrierCost;
    private Instant estimatedDeliveryAt;
    private String inventoryReservationRef;
    private String availableShippingQuotes;

    private Instant createdAt;
    private Instant updatedAt;

    @Builder.Default
    private List<CheckoutItem> items = new ArrayList<>();

    public static Checkout createNew(UUID cartId, UUID userId, String idempotencyKey, Instant expiresAt) {
        Instant now = Instant.now();
        return Checkout.builder()
                .checkoutId(UUID.randomUUID())
                .cartId(cartId)
                .userId(userId)
                .idempotencyKey(idempotencyKey != null ? idempotencyKey : UUID.randomUUID().toString())
                .status(CheckoutStatus.STARTED)
                .expiresAt(expiresAt)
                .currency("VND")
                .subtotal(BigDecimal.ZERO)
                .taxAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.ZERO)
                .totalAmount(BigDecimal.ZERO)
                .createdAt(now)
                .updatedAt(now)
                .items(new ArrayList<>())
                .build();
    }

    public void addItem(CheckoutItem item) {
        if (this.items == null) {
            this.items = new ArrayList<>();
        }
        item.setCheckoutId(this.checkoutId);
        this.items.add(item);
        recalculateTotals();
    }

    public void recalculateTotals() {
        BigDecimal sum = BigDecimal.ZERO;
        if (this.items != null) {
            for (CheckoutItem item : this.items) {
                if (item.getSubtotal() != null) {
                    sum = sum.add(item.getSubtotal());
                } else if (item.getUnitPrice() != null) {
                    sum = sum.add(item.getUnitPrice().multiply(BigDecimal.valueOf(item.getQuantity())));
                }
            }
        }
        this.subtotal = sum;
        BigDecimal tax = this.taxAmount != null ? this.taxAmount : BigDecimal.ZERO;
        BigDecimal shipping = this.shippingFee != null ? this.shippingFee : BigDecimal.ZERO;
        BigDecimal discount = this.discountAmount != null ? this.discountAmount : BigDecimal.ZERO;

        BigDecimal total = this.subtotal.add(tax).add(shipping).subtract(discount);
        this.totalAmount = total.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : total;
        this.updatedAt = Instant.now();
    }

    public boolean isExpired() {
        return expiresAt != null && expiresAt.isBefore(Instant.now());
    }

    public boolean isOpen() {
        return status != null && status.isOpen();
    }

    public boolean canPlaceOrder() {
        return !isExpired() && isOpen();
    }

    public void confirmShipping(String shippingQuoteId,
                                String carrierCode,
                                String carrierServiceCode,
                                BigDecimal carrierCost,
                                Instant estimatedDeliveryAt,
                                BigDecimal customerShippingFee,
                                String shippingAddressJson) {
        this.shippingQuoteId = shippingQuoteId;
        this.carrierCost = carrierCost;
        confirmShipping(carrierCode, carrierServiceCode, estimatedDeliveryAt, customerShippingFee, shippingAddressJson);
    }

    public void confirmShipping(String carrierCode,
                                String carrierServiceCode,
                                Instant estimatedDeliveryAt,
                                BigDecimal customerShippingFee,
                                String shippingAddressJson) {
        if (!isOpen() || isExpired()) {
            throw new IllegalStateException("Cannot confirm shipping for expired or non-open checkout session");
        }
        this.carrierCode = carrierCode;
        this.carrierServiceCode = carrierServiceCode;
        this.estimatedDeliveryAt = estimatedDeliveryAt;
        this.shippingFee = customerShippingFee != null ? customerShippingFee : BigDecimal.ZERO;
        this.shippingAddress = shippingAddressJson;
        this.status = CheckoutStatus.CONFIRMED;
        recalculateTotals();
    }

    public void markCompleted() {
        this.status = CheckoutStatus.COMPLETED;
        this.updatedAt = Instant.now();
    }

    public void markExpired() {
        if (!isOpen()) {
            return;
        }
        this.status = CheckoutStatus.EXPIRED;
        this.updatedAt = Instant.now();
    }

    public void markCancelled() {
        this.status = CheckoutStatus.CANCELLED;
        this.updatedAt = Instant.now();
    }
}

