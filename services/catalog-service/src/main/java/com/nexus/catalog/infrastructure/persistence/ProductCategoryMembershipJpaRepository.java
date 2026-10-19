package com.nexus.catalog.infrastructure.persistence;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ProductCategoryMembershipJpaRepository
        extends JpaRepository<ProductCategoryMembershipJpaEntity, ProductCategoryMembershipId> {

    List<ProductCategoryMembershipJpaEntity> findByIdProductId(UUID productId);

    List<ProductCategoryMembershipJpaEntity> findByIdProductIdIn(Collection<UUID> productIds);
}
