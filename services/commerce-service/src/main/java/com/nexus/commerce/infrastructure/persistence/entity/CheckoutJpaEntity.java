package com.nexus.commerce.infrastructure.persistence.entity;

import com.nexus.commerce.domain.model.CheckoutStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "checkout", schema = "commerce_svc")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CheckoutJpaEntity {

    @Id
    @Column(name = "checkout_id", nullable = false)
    private UUID checkoutId;

    @Column(name = "cart_id", nullable = false)
    private UUID cartId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "coupon_id")
    private UUID couponId;

    @Column(name = "idempotency_key", length = 100, nullable = false, unique = true)
    private String idempotencyKey;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private CheckoutStatus status;

    @Column(name = "expires_at")
    private Instant expiresAt;

    @org.hibernate.annotations.JdbcTypeCode(java.sql.Types.CHAR)
    @Column(name = "currency", length = 3, nullable = false)
    private String currency;

    @Column(name = "subtotal", precision = 19, scale = 2, nullable = false)
    private BigDecimal subtotal;

    @Column(name = "tax_amount", precision = 19, scale = 2, nullable = false)
    private BigDecimal taxAmount;

    @Column(name = "discount_amount", precision = 19, scale = 2, nullable = false)
    private BigDecimal discountAmount;

    @Column(name = "shipping_fee", precision = 19, scale = 2, nullable = false)
    private BigDecimal shippingFee;

    @Column(name = "total_amount", precision = 19, scale = 2, nullable = false)
    private BigDecimal totalAmount;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "shipping_address", columnDefinition = "jsonb")
    private String shippingAddress;

    @Column(name = "payment_method", length = 30)
    private String paymentMethod;

    @Column(name = "shipping_quote_id", length = 100)
    private String shippingQuoteId;

    @Column(name = "carrier_code", length = 50)
    private String carrierCode;

    @Column(name = "carrier_service_code", length = 50)
    private String carrierServiceCode;

    @Column(name = "carrier_cost", precision = 19, scale = 2)
    private BigDecimal carrierCost;

    @Column(name = "estimated_delivery_at")
    private Instant estimatedDeliveryAt;

    @Column(name = "inventory_reservation_ref", length = 100)
    private String inventoryReservationRef;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "available_shipping_quotes", columnDefinition = "jsonb")
    private String availableShippingQuotes;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "checkout", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<CheckoutItemJpaEntity> items = new ArrayList<>();

    public void addItem(CheckoutItemJpaEntity item) {
        if (items == null) {
            items = new ArrayList<>();
        }
        items.add(item);
        item.setCheckout(this);
    }
}

