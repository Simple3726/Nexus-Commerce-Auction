package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface OrderSpringDataRepository extends JpaRepository<OrderJpaEntity, UUID> {

    @Override
    @EntityGraph(attributePaths = {"items"})
    Optional<OrderJpaEntity> findById(UUID orderId);

    @EntityGraph(attributePaths = {"items"})
    Optional<OrderJpaEntity> findByOrderNumber(String orderNumber);

    @EntityGraph(attributePaths = {"items"})
    Optional<OrderJpaEntity> findByIdempotencyKey(String idempotencyKey);

    @EntityGraph(attributePaths = {"items"})
    Optional<OrderJpaEntity> findByCheckoutId(UUID checkoutId);

    List<OrderJpaEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);
}
