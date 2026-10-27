package com.nexus.catalog.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ProductImageJpaRepository extends JpaRepository<ProductImageJpaEntity, UUID> {

    List<ProductImageJpaEntity> findByProductIdInOrderBySortOrderAscIdAsc(List<UUID> productIds);

    List<ProductImageJpaEntity> findByProductIdOrderBySortOrderAscIdAsc(UUID productId);

    void deleteByProductId(UUID productId);

    List<ProductImageJpaEntity> findByImageUrlContaining(String partialUrl);
}
