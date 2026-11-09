package com.nexus.commerce.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

@Entity
@Table(name = "coupon", schema = "commerce_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CouponJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "coupon_id", nullable = false, updatable = false)
    private UUID couponId;

    @Column(name = "code", nullable = false, unique = true, length = 50)
    private String code;

    @Column(name = "name", nullable = false)
    private String name;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "creator_role", nullable = false, length = 20)
    @Builder.Default
    private String creatorRole = "ADMIN";

    @Column(name = "seller_id")
    private UUID sellerId;

    @Column(name = "store_id")
    private UUID storeId;

    @Column(name = "discount_type", nullable = false, length = 30)
    private String discountType;

    @Column(name = "discount_value", nullable = false, precision = 19, scale = 2)
    private BigDecimal discountValue;

    @Column(name = "discount_label", length = 100)
    private String discountLabel;

    @Column(name = "min_spend", precision = 19, scale = 2)
    private BigDecimal minSpend;

    @Column(name = "min_order_amount", precision = 19, scale = 2)
    private BigDecimal minOrderAmount;

    @Column(name = "max_cap", precision = 19, scale = 2)
    private BigDecimal maxCap;

    @Column(name = "max_discount", precision = 19, scale = 2)
    private BigDecimal maxDiscount;

    @Column(name = "usage_limit")
    private Integer usageLimit;

    @Column(name = "usage_limit_per_user")
    @Builder.Default
    private Integer usageLimitPerUser = 1;

    @Column(name = "used_count", nullable = false)
    @Builder.Default
    private Integer usedCount = 0;

    @Column(name = "is_public", nullable = false)
    @Builder.Default
    private Boolean isPublic = true;

    @Column(name = "starts_at")
    private Instant startsAt;

    @Column(name = "ends_at")
    private Instant endsAt;

    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private String status = "ACTIVE";

    @Column(name = "date_range", length = 150)
    private String dateRange;

    @Column(name = "scope", nullable = false, length = 50)
    @Builder.Default
    private String scope = "GLOBAL";

    @Column(name = "target_products_json", columnDefinition = "TEXT")
    private String targetProductsJson;

    @Column(name = "category_ids_json", columnDefinition = "TEXT")
    private String categoryIdsJson;

    @Column(name = "shipping_options_json", columnDefinition = "TEXT")
    private String shippingOptionsJson;

    @Column(name = "target_audience", length = 100)
    private String targetAudience;

    @Column(name = "categories", columnDefinition = "TEXT")
    private String categories;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    public void onPrePersist() {
        if (code != null) {
            code = code.trim().toUpperCase(Locale.ROOT);
        }
        if (creatorRole == null || creatorRole.isBlank()) {
            creatorRole = (sellerId != null) ? "SELLER" : "ADMIN";
        }
        if (isPublic == null) {
            isPublic = true;
        }
        if (usageLimitPerUser == null) {
            usageLimitPerUser = 1;
        }
        if (usedCount == null) {
            usedCount = 0;
        }
        if (status == null || status.isBlank()) {
            status = "ACTIVE";
        }
        syncLegacyMonetaryFields();
    }

    @PreUpdate
    public void onPreUpdate() {
        if (code != null) {
            code = code.trim().toUpperCase(Locale.ROOT);
        }
        syncLegacyMonetaryFields();
    }

    private void syncLegacyMonetaryFields() {
        if (minOrderAmount == null && minSpend != null) {
            minOrderAmount = minSpend;
        } else if (minSpend == null && minOrderAmount != null) {
            minSpend = minOrderAmount;
        }
        if (maxDiscount == null && maxCap != null) {
            maxDiscount = maxCap;
        } else if (maxCap == null && maxDiscount != null) {
            maxCap = maxDiscount;
        }
    }
}
