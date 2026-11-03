package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.PaymentJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PaymentSpringDataRepository extends JpaRepository<PaymentJpaEntity, UUID> {

    Optional<PaymentJpaEntity> findByOrderIdAndAttemptNo(UUID orderId, int attemptNo);

    Optional<PaymentJpaEntity> findByProviderAndProviderRef(String provider, String providerRef);

    @Query("SELECT p FROM PaymentJpaEntity p WHERE p.orderId = :orderId ORDER BY p.attemptNo DESC LIMIT 1")
    Optional<PaymentJpaEntity> findLatestByOrderId(@Param("orderId") UUID orderId);

    @Query("SELECT p FROM PaymentJpaEntity p WHERE p.status = 'PENDING' AND p.expiresAt < :threshold")
    List<PaymentJpaEntity> findPendingExpired(@Param("threshold") Instant threshold);
}
