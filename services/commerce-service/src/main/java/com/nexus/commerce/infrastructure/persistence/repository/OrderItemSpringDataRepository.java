package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.OrderItemJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface OrderItemSpringDataRepository extends JpaRepository<OrderItemJpaEntity, UUID> {

    List<OrderItemJpaEntity> findByOrderOrderId(UUID orderId);

    @Query("SELECT i FROM OrderItemJpaEntity i WHERE i.order.orderId = :orderId")
    List<OrderItemJpaEntity> findByOrderId(@Param("orderId") UUID orderId);
}
