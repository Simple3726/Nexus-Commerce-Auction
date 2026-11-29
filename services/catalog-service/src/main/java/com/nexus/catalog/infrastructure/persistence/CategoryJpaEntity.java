package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductDomainType;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "categories")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CategoryJpaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.AUTO)
    private UUID id;

    @Column(name = "parent_id")
    private UUID parentId;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(name = "slug", length = 180)
    private String slug;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private Integer level;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "ACTIVE";

    /** Null is reserved for a legacy Category awaiting explicit classification. */
    @Enumerated(EnumType.STRING)
    @Column(name = "scope", length = 10)
    private CategoryScope scope;

    /** Store owner when scope is STORE; no cross-service foreign key exists. */
    @Column(name = "seller_id")
    private UUID sellerId;

    @Enumerated(EnumType.STRING)
    @Column(name = "domain_type", nullable = false, length = 30)
    @Builder.Default
    private ProductDomainType domainType = ProductDomainType.STANDARD;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "updated_by")
    private UUID updatedBy;
}
