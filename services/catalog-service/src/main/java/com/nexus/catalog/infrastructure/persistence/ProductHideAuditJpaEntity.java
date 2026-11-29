package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.ProductHideAuditAction;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** Read model of the append-only Product Hide audit trail populated by V7. */
@Entity
@Table(name = "product_hide_audit")
@Getter
@NoArgsConstructor
public class ProductHideAuditJpaEntity {

    @Id
    @Column(name = "audit_id")
    private UUID auditId;

    @Column(name = "product_id", nullable = false)
    private UUID productId;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false)
    private ProductHideAuditAction eventType;

    @Column(name = "actor_id", nullable = false)
    private UUID actorId;

    @Column(name = "reason", nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Column(name = "state_version", nullable = false)
    private Long stateVersion;
}
