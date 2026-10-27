package com.nexus.catalog.infrastructure.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(
        name = "product_category_memberships",
        indexes = @Index(
                name = "ix_product_category_memberships_category_product",
                columnList = "category_id, product_id"
        )
)
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductCategoryMembershipJpaEntity {

    @EmbeddedId
    private ProductCategoryMembershipId id;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Column(name = "created_by")
    private UUID createdBy;

    public static ProductCategoryMembershipJpaEntity current(UUID productId, UUID categoryId, UUID createdBy) {
        return ProductCategoryMembershipJpaEntity.builder()
                .id(new ProductCategoryMembershipId(productId, categoryId))
                .createdBy(createdBy)
                .build();
    }
}
