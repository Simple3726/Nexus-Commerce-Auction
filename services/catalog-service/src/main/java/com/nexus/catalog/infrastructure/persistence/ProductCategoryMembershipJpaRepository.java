package com.nexus.catalog.infrastructure.persistence;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface ProductCategoryMembershipJpaRepository
        extends JpaRepository<ProductCategoryMembershipJpaEntity, ProductCategoryMembershipId> {

    List<ProductCategoryMembershipJpaEntity> findByIdProductId(UUID productId);

    List<ProductCategoryMembershipJpaEntity> findByIdProductIdIn(Collection<UUID> productIds);

    @Query("SELECT CASE WHEN COUNT(m) > 0 THEN true ELSE false END "
            + "FROM ProductCategoryMembershipJpaEntity m WHERE m.id.categoryId = :categoryId")
    boolean existsByCategoryId(@Param("categoryId") UUID categoryId);
}
