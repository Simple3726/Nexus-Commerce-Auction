package com.nexus.catalog.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ProductVariantJpaRepository extends JpaRepository<ProductVariantJpaEntity, UUID> {

    List<ProductVariantJpaEntity> findByProductIdInAndDeletedAtIsNull(List<UUID> productIds);

    List<ProductVariantJpaEntity> findByProductIdAndDeletedAtIsNull(UUID productId);

    Optional<ProductVariantJpaEntity> findByIdAndProductIdAndDeletedAtIsNull(UUID id, UUID productId);

    Optional<ProductVariantJpaEntity> findByIdAndDeletedAtIsNull(UUID id);

    Optional<ProductVariantJpaEntity> findBySkuAndDeletedAtIsNull(String sku);

    Optional<ProductVariantJpaEntity> findBySkuIgnoreCaseAndDeletedAtIsNull(String sku);

    /**
     * The DB constraint {@code uq_variants_sku} is global and also covers soft-deleted rows,
     * so SKU uniqueness must be checked without filtering on {@code deleted_at}.
     */
    boolean existsBySku(String sku);

    boolean existsBySkuAndDeletedAtIsNull(String sku);

    boolean existsBySkuAndIdNotAndDeletedAtIsNull(String sku, UUID id);
}
