package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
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
 * Current state of one mandatory STORE-to-GLOBAL Category mapping.
 *
 * <p>The STORE Category ID is the primary key, so a STORE Category can never
 * have more than one current target. Review history is retained separately by
 * the database audit table.</p>
 */
@Entity
@Table(name = "store_category_global_mappings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StoreCategoryGlobalMappingJpaEntity {

    @Id
    @Column(name = "store_category_id", nullable = false, updatable = false)
    private UUID storeCategoryId;

    @Column(name = "current_request_id", nullable = false)
    private UUID currentRequestId;

    @Column(name = "global_category_id", nullable = false)
    private UUID globalCategoryId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    @Builder.Default
    private StoreCategoryGlobalMappingStatus status = StoreCategoryGlobalMappingStatus.PENDING;

    @Column(name = "requested_by", nullable = false)
    private UUID requestedBy;

    @Column(name = "requested_at", nullable = false)
    @Builder.Default
    private Instant requestedAt = Instant.now();

    @Column(name = "request_reason", columnDefinition = "TEXT")
    private String requestReason;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "review_reason", columnDefinition = "TEXT")
    private String reviewReason;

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

    @PreUpdate
    public void onUpdate() {
        updatedAt = Instant.now();
    }
}
