package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.RefundJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RefundSpringDataRepository extends JpaRepository<RefundJpaEntity, UUID> {

    List<RefundJpaEntity> findByPaymentId(UUID paymentId);

    List<RefundJpaEntity> findByOrderId(UUID orderId);
}
