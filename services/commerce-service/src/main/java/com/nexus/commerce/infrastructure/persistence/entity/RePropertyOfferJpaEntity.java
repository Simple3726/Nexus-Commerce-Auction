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
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "re_property_offer", schema = "commerce_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RePropertyOfferJpaEntity {

    @Id
    @Column(name = "offer_id", length = 50)
    private String offerId;

    @Column(name = "property_id", nullable = false, length = 50)
    private String propertyId;

    @Column(name = "property_title", nullable = false, length = 255)
    private String propertyTitle;

    @Column(name = "listed_price", nullable = false, precision = 19, scale = 2)
    private BigDecimal listedPrice;

    @Column(name = "buyer_id", nullable = false)
    private UUID buyerId;

    @Column(name = "seller_id")
    private UUID sellerId;

    @Column(name = "seller_name", length = 255)
    private String sellerName;

    @Column(name = "current_offered_price", nullable = false, precision = 19, scale = 2)
    private BigDecimal currentOfferedPrice;

    @Column(name = "last_counter_price", precision = 19, scale = 2)
    private BigDecimal lastCounterPrice;

    @Column(name = "final_agreed_price", precision = 19, scale = 2)
    private BigDecimal finalAgreedPrice;

    @Column(name = "payment_plan", length = 50)
    private String paymentPlan;

    @Column(name = "contingencies", columnDefinition = "TEXT")
    private String contingencies;

    @Column(name = "valid_until")
    private LocalDate validUntil;

    @Column(name = "status", nullable = false, length = 30)
    private String status;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) this.createdAt = now;
        if (this.updatedAt == null) this.updatedAt = now;
        if (this.status == null) this.status = "PENDING_SELLER";
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }
}

