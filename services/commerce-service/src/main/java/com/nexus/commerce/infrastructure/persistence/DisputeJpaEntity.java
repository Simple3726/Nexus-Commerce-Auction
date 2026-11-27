package com.nexus.commerce.infrastructure.persistence;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "dispute", schema = "commerce_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DisputeJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "dispute_id", nullable = false, updatable = false)
    private UUID disputeId;

    @Column(name = "dispute_code", nullable = false, unique = true, length = 50)
    private String disputeCode;

    @Column(name = "order_id")
    private UUID orderId;

    @Column(name = "buyer_id", length = 50)
    private String buyerId;

    @Column(name = "buyer_name", length = 100)
    private String buyerName;

    @Column(name = "buyer_trust_score")
    private Integer buyerTrustScore;

    @Column(name = "seller_id", length = 50)
    private String sellerId;

    @Column(name = "seller_name", length = 100)
    private String sellerName;

    @Column(name = "seller_trust_score")
    private Integer sellerTrustScore;

    @Column(name = "item_title", nullable = false)
    private String itemTitle;

    @Column(name = "escrow_amount", nullable = false, precision = 19, scale = 2)
    @Builder.Default
    private BigDecimal escrowAmount = BigDecimal.ZERO;

    @Column(name = "escrow_state", nullable = false, length = 20)
    @Builder.Default
    private String escrowState = "locked";

    @Column(name = "priority", nullable = false, length = 20)
    @Builder.Default
    private String priority = "high";

    @Column(name = "dispute_type", nullable = false, length = 50)
    @Builder.Default
    private String disputeType = "non_delivery";

    @Column(name = "type_badge", length = 50)
    private String typeBadge;

    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private String status = "OPEN";

    @Column(name = "reason_title", nullable = false)
    private String reasonTitle;

    @Column(name = "reason_desc", columnDefinition = "TEXT")
    private String reasonDesc;

    @Column(name = "resolution_type", length = 30)
    private String resolutionType;

    @Column(name = "trust_penalty")
    private Integer trustPenalty;

    @Column(name = "admin_notes", columnDefinition = "TEXT")
    private String adminNotes;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    @Column(name = "is_demo_seed", nullable = false)
    @Builder.Default
    private Boolean isDemoSeed = false;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}

