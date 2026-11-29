package com.nexus.catalog.infrastructure.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Current Product-specific moderation state. It is not a Product lifecycle
 * status and must not be used to mutate a Product or its memberships.
 */
@Entity
@Table(name = "product_hide_states")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductHideStateJpaEntity {

    @Id
    @Column(name = "product_id", nullable = false, updatable = false)
    private UUID productId;

    @Column(name = "is_hidden", nullable = false)
    @Builder.Default
    private boolean hidden = false;

    @Column(name = "hidden_by")
    private UUID hiddenBy;

    @Column(name = "hidden_at")
    private Instant hiddenAt;

    @Column(name = "hide_reason", columnDefinition = "TEXT")
    private String hideReason;

    @Column(name = "unhidden_by")
    private UUID unhiddenBy;

    @Column(name = "unhidden_at")
    private Instant unhiddenAt;

    @Column(name = "unhide_reason", columnDefinition = "TEXT")
    private String unhideReason;

    @Version
    @Column(nullable = false)
    @Builder.Default
    private Long version = 0L;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();

    public static ProductHideStateJpaEntity hidden(UUID productId, UUID actorId, String reason) {
        return ProductHideStateJpaEntity.builder()
                .productId(productId)
                .hidden(true)
                .hiddenBy(actorId)
                .hiddenAt(Instant.now())
                .hideReason(reason)
                .build();
    }

    public void hide(UUID actorId, String reason) {
        hidden = true;
        hiddenBy = actorId;
        hiddenAt = Instant.now();
        hideReason = reason;
        unhiddenBy = null;
        unhiddenAt = null;
        unhideReason = null;
    }

    public void unhide(UUID actorId, String reason) {
        hidden = false;
        unhiddenBy = actorId;
        unhiddenAt = Instant.now();
        unhideReason = reason;
    }

    @PreUpdate
    public void onUpdate() {
        updatedAt = Instant.now();
    }
}
