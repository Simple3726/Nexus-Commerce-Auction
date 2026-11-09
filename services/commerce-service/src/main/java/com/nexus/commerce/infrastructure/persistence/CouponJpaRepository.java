package com.nexus.commerce.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CouponJpaRepository extends JpaRepository<CouponJpaEntity, UUID> {
    Optional<CouponJpaEntity> findByCodeIgnoreCase(String code);
    boolean existsByCodeIgnoreCase(String code);
    List<CouponJpaEntity> findAllByOrderByCreatedAtDesc();
    List<CouponJpaEntity> findByStatusIgnoreCaseOrderByCreatedAtDesc(String status);
    List<CouponJpaEntity> findByCreatorRoleOrderByCreatedAtDesc(String creatorRole);
    List<CouponJpaEntity> findByCreatorRoleAndSellerIdOrderByCreatedAtDesc(String creatorRole, UUID sellerId);

    @Modifying
    @Query("""
        UPDATE CouponJpaEntity c
        SET c.usedCount = COALESCE(c.usedCount, 0) + 1,
            c.updatedAt = CURRENT_TIMESTAMP
        WHERE c.couponId = :couponId
          AND c.status = 'ACTIVE'
          AND (c.usageLimit IS NULL OR COALESCE(c.usedCount, 0) < c.usageLimit)
        """)
    int incrementUsedCountIfAvailable(@Param("couponId") UUID couponId);
}
