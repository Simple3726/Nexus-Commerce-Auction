package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.commerce.infrastructure.persistence.entity.PaymentJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.PaymentSpringDataRepository;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
public class PaymentRepositoryAdapter implements PaymentRepository {

    private final PaymentSpringDataRepository repository;

    public PaymentRepositoryAdapter(PaymentSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public Payment save(Payment payment) {
        PaymentJpaEntity entity = toEntity(payment);
        PaymentJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<Payment> findById(UUID paymentId) {
        return repository.findById(paymentId).map(this::toDomain);
    }

    @Override
    public Optional<Payment> findByOrderIdAndAttemptNo(UUID orderId, int attemptNo) {
        return repository.findByOrderIdAndAttemptNo(orderId, attemptNo).map(this::toDomain);
    }

    @Override
    public Optional<Payment> findByProviderAndProviderRef(String provider, String providerRef) {
        return repository.findByProviderAndProviderRef(provider, providerRef).map(this::toDomain);
    }

    @Override
    public Optional<Payment> findLatestByOrderId(UUID orderId) {
        return repository.findLatestByOrderId(orderId).map(this::toDomain);
    }

    @Override
    public List<Payment> findAllByOrderId(UUID orderId) {
        return repository.findAllByOrderIdOrderByAttemptNoAsc(orderId).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Payment> findLatestByOrderIds(Collection<UUID> orderIds) {
        if (orderIds == null || orderIds.isEmpty()) {
            return List.of();
        }
        return repository.findLatestByOrderIds(orderIds).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Payment> findPendingExpired(Instant threshold) {
        return repository.findPendingExpired(threshold).stream()
                .map(this::toDomain)
                .toList();
    }

    private PaymentJpaEntity toEntity(Payment domain) {
        return PaymentJpaEntity.builder()
                .paymentId(domain.getPaymentId())
                .orderId(domain.getOrderId())
                .provider(domain.getProvider())
                .method(domain.getMethod())
                .attemptNo(domain.getAttemptNo())
                .status(domain.getStatus() != null ? domain.getStatus().name() : PaymentStatus.PENDING.name())
                .amount(domain.getAmount())
                .currency(domain.getCurrency() != null ? domain.getCurrency() : "VND")
                .providerRef(domain.getProviderRef())
                .idempotencyKey(domain.getIdempotencyKey() != null ? domain.getIdempotencyKey() : "PAY-" + UUID.randomUUID())
                .expiresAt(domain.getExpiresAt())
                .paidAt(domain.getPaidAt())
                .failureCode(domain.getFailureCode())
                .failureReason(domain.getFailureReason())
                .reconciliationStatus(domain.getReconciliationStatus())
                .createdAt(domain.getCreatedAt() != null ? domain.getCreatedAt() : Instant.now())
                .updatedAt(domain.getUpdatedAt() != null ? domain.getUpdatedAt() : Instant.now())
                .build();
    }

    private Payment toDomain(PaymentJpaEntity entity) {
        PaymentStatus status = null;
        if (entity.getStatus() != null) {
            try {
                status = PaymentStatus.valueOf(entity.getStatus());
            } catch (IllegalArgumentException ignored) {
            }
        }
        return Payment.builder()
                .paymentId(entity.getPaymentId())
                .orderId(entity.getOrderId())
                .provider(entity.getProvider())
                .method(entity.getMethod())
                .attemptNo(entity.getAttemptNo())
                .status(status)
                .amount(entity.getAmount())
                .currency(entity.getCurrency())
                .providerRef(entity.getProviderRef())
                .idempotencyKey(entity.getIdempotencyKey())
                .expiresAt(entity.getExpiresAt())
                .paidAt(entity.getPaidAt())
                .failureCode(entity.getFailureCode())
                .failureReason(entity.getFailureReason())
                .reconciliationStatus(entity.getReconciliationStatus())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
