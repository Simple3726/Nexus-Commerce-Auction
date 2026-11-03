package com.nexus.commerce.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.Instant;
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

    @Column(name = "discount_type", nullable = false, length = 20)
    private String discountType;

    @Column(name = "discount_value", nullable = false, precision = 19, scale = 2)
    private BigDecimal discountValue;

    @Column(name = "discount_label", length = 100)
    private String discountLabel;

    @Column(name = "min_spend", precision = 19, scale = 2)
    private BigDecimal minSpend;

    @Column(name = "max_cap", precision = 19, scale = 2)
    private BigDecimal maxCap;

    @Column(name = "usage_limit")
    private Integer usageLimit;

    @Column(name = "used_count", nullable = false)
    @Builder.Default
    private Integer usedCount = 0;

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
}

