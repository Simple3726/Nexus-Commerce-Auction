package com.nexus.commerce.infrastructure.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "re_property_deposit", schema = "commerce_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RePropertyDepositJpaEntity {

    @Id
    @Column(name = "deposit_id", length = 50)
    private String depositId;

    @Column(name = "offer_id", length = 50)
    private String offerId;

    @Column(name = "property_id", nullable = false, length = 50)
    private String propertyId;

    @Column(name = "property_title", nullable = false, length = 255)
    private String propertyTitle;

    @Column(name = "buyer_id", nullable = false)
    private UUID buyerId;

    @Column(name = "agreed_price", nullable = false, precision = 19, scale = 2)
    private BigDecimal agreedPrice;

    @Column(name = "deposit_amount", nullable = false, precision = 19, scale = 2)
    private BigDecimal depositAmount;

    @Column(name = "payment_method", nullable = false, length = 30)
    private String paymentMethod;

    @Column(name = "order_id")
    private UUID orderId;

    @Column(name = "payment_id")
    private UUID paymentId;

    @Column(name = "transfer_code", length = 100)
    private String transferCode;

    @Column(name = "payment_url", columnDefinition = "TEXT")
    private String paymentUrl;

    @Column(name = "agreed_terms", nullable = false)
    private Boolean agreedTerms;

    @Column(name = "status", nullable = false, length = 30)
    private String status;

    @Column(name = "transaction_ref", length = 100)
    private String transactionRef;

    @Column(name = "receipt_qr_url", columnDefinition = "TEXT")
    private String receiptQrUrl;

    @Column(name = "transaction_id", length = 50)
    private String transactionId;

    @Column(name = "expires_at")
    private Instant expiresAt;

    @Column(name = "paid_at")
    private Instant paidAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) this.createdAt = now;
        if (this.updatedAt == null) this.updatedAt = now;
        if (this.status == null) this.status = "AWAITING_PAYMENT";
        if (this.agreedTerms == null) this.agreedTerms = true;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }
}

