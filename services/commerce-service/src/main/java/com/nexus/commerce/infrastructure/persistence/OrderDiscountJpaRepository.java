package com.nexus.commerce.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface OrderDiscountJpaRepository extends JpaRepository<OrderDiscountJpaEntity, UUID> {
    boolean existsByCouponId(UUID couponId);
    long countByCouponIdAndUserId(UUID couponId, UUID userId);
    List<OrderDiscountJpaEntity> findByOrderId(UUID orderId);
}
