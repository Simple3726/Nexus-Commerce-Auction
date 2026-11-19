package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.PaymentJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PaymentSpringDataRepository extends JpaRepository<PaymentJpaEntity, UUID> {

    Optional<PaymentJpaEntity> findByOrderIdAndAttemptNo(UUID orderId, int attemptNo);

    Optional<PaymentJpaEntity> findByProviderAndProviderRef(String provider, String providerRef);

    @Query("SELECT p FROM PaymentJpaEntity p WHERE p.orderId = :orderId ORDER BY p.attemptNo DESC LIMIT 1")
    Optional<PaymentJpaEntity> findLatestByOrderId(@Param("orderId") UUID orderId);

    List<PaymentJpaEntity> findAllByOrderIdOrderByAttemptNoAsc(UUID orderId);

    @Query(value = """
            SELECT DISTINCT ON (order_id) *
            FROM commerce_svc.payment
            WHERE order_id IN (:orderIds)
            ORDER BY order_id, attempt_no DESC
            """, nativeQuery = true)
    List<PaymentJpaEntity> findLatestByOrderIds(@Param("orderIds") Collection<UUID> orderIds);

    @Query(value = "SELECT * FROM commerce_svc.payment WHERE status = 'PENDING' AND expires_at < :threshold ORDER BY expires_at ASC LIMIT 50 FOR UPDATE SKIP LOCKED", nativeQuery = true)
    List<PaymentJpaEntity> findPendingExpired(@Param("threshold") Instant threshold);
}
