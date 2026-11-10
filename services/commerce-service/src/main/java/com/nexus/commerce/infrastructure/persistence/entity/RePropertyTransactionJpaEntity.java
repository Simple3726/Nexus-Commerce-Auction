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
@Table(name = "re_property_transaction", schema = "commerce_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RePropertyTransactionJpaEntity {

    @Id
    @Column(name = "transaction_id", length = 50)
    private String transactionId;

    @Column(name = "deposit_id", length = 50)
    private String depositId;

    @Column(name = "offer_id", length = 50)
    private String offerId;

    @Column(name = "property_id", nullable = false, length = 50)
    private String propertyId;

    @Column(name = "property_title", nullable = false, length = 255)
    private String propertyTitle;

    @Column(name = "legal_status", nullable = false, length = 100)
    private String legalStatus;

    @Column(name = "total_value", nullable = false, precision = 19, scale = 2)
    private BigDecimal totalValue;

    @Column(name = "deposit_paid", nullable = false, precision = 19, scale = 2)
    private BigDecimal depositPaid;

    @Column(name = "current_stage", nullable = false, length = 30)
    private String currentStage;

    @Column(name = "buyer_id", nullable = false)
    private UUID buyerId;

    @Column(name = "buyer_name", nullable = false, length = 255)
    private String buyerName;

    @Column(name = "seller_id")
    private UUID sellerId;

    @Column(name = "seller_name", nullable = false, length = 255)
    private String sellerName;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) this.createdAt = now;
        if (this.updatedAt == null) this.updatedAt = now;
        if (this.currentStage == null) this.currentStage = "CONTRACT_SIGNING";
        if (this.legalStatus == null) this.legalStatus = "Sổ hồng riêng";
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }
}

