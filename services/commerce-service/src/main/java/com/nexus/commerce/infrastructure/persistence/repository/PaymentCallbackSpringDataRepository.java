package com.nexus.commerce.infrastructure.persistence.repository;

import com.nexus.commerce.infrastructure.persistence.entity.PaymentCallbackJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PaymentCallbackSpringDataRepository extends JpaRepository<PaymentCallbackJpaEntity, UUID> {

    Optional<PaymentCallbackJpaEntity> findByProviderAndProviderEventId(String provider, String providerEventId);

    boolean existsByProviderAndProviderEventId(String provider, String providerEventId);

    @Query(value = "SELECT * FROM commerce_svc.payment_callback WHERE processed_at IS NULL ORDER BY received_at ASC LIMIT :limit FOR UPDATE SKIP LOCKED", nativeQuery = true)
    List<PaymentCallbackJpaEntity> findUnprocessedForUpdate(@Param("limit") int limit);
}
