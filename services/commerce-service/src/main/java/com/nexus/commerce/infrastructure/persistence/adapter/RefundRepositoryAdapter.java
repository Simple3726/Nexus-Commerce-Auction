package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.Refund;
import com.nexus.commerce.domain.repository.RefundRepository;
import com.nexus.commerce.infrastructure.persistence.entity.RefundJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.RefundSpringDataRepository;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
public class RefundRepositoryAdapter implements RefundRepository {

    private final RefundSpringDataRepository repository;

    public RefundRepositoryAdapter(RefundSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public Refund save(Refund refund) {
        RefundJpaEntity entity = toEntity(refund);
        RefundJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<Refund> findById(UUID refundId) {
        return repository.findById(refundId).map(this::toDomain);
    }

    @Override
    public List<Refund> findByPaymentId(UUID paymentId) {
        return repository.findByPaymentId(paymentId).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Refund> findByOrderId(UUID orderId) {
        return repository.findByOrderId(orderId).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Refund> findPendingRefunds(int limit) {
        return repository.findPendingRefundsForUpdate(limit).stream()
                .map(this::toDomain)
                .toList();
    }

    private RefundJpaEntity toEntity(Refund domain) {
        UUID refundId = domain.getRefundId() != null ? domain.getRefundId() : UUID.randomUUID();
        String idempotencyKey = (domain.getIdempotencyKey() != null && !domain.getIdempotencyKey().isBlank())
                ? domain.getIdempotencyKey()
                : "AUTO-REFUND-" + (domain.getPaymentId() != null ? domain.getPaymentId() : refundId);
        return RefundJpaEntity.builder()
                .refundId(refundId)
                .paymentId(domain.getPaymentId())
                .orderId(domain.getOrderId())
                .amount(domain.getAmount())
                .currency(domain.getCurrency() != null ? domain.getCurrency() : "VND")
                .reason(domain.getReason())
                .status(domain.getStatus() != null ? domain.getStatus() : "PENDING")
                .providerRef(domain.getProviderRef())
                .idempotencyKey(idempotencyKey)
                .requestedBy(domain.getRequestedBy())
                .completedAt(domain.getCompletedAt())
                .createdAt(domain.getCreatedAt() != null ? domain.getCreatedAt() : Instant.now())
                .updatedAt(domain.getUpdatedAt() != null ? domain.getUpdatedAt() : Instant.now())
                .build();
    }

    private Refund toDomain(RefundJpaEntity entity) {
        return Refund.builder()
                .refundId(entity.getRefundId())
                .paymentId(entity.getPaymentId())
                .orderId(entity.getOrderId())
                .amount(entity.getAmount())
                .currency(entity.getCurrency())
                .reason(entity.getReason())
                .status(entity.getStatus())
                .providerRef(entity.getProviderRef())
                .idempotencyKey(entity.getIdempotencyKey())
                .requestedBy(entity.getRequestedBy())
                .completedAt(entity.getCompletedAt())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
