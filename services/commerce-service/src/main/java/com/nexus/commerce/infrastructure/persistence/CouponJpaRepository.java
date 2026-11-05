package com.nexus.commerce.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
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
}
