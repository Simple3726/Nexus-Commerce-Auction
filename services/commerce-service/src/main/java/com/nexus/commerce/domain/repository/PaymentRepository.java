package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.Payment;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository {

    Payment save(Payment payment);

    Optional<Payment> findById(UUID paymentId);

    Optional<Payment> findByOrderIdAndAttemptNo(UUID orderId, int attemptNo);

    Optional<Payment> findByProviderAndProviderRef(String provider, String providerRef);

    Optional<Payment> findLatestByOrderId(UUID orderId);

    default List<Payment> findAllByOrderId(UUID orderId) {
        return List.of();
    }

    default List<Payment> findLatestByOrderIds(Collection<UUID> orderIds) {
        return List.of();
    }

    List<Payment> findPendingExpired(Instant threshold);
}
