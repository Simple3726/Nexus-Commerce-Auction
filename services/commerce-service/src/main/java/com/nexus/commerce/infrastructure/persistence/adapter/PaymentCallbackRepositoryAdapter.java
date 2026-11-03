package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.PaymentCallback;
import com.nexus.commerce.domain.repository.PaymentCallbackRepository;
import com.nexus.commerce.infrastructure.persistence.entity.PaymentCallbackJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.PaymentCallbackSpringDataRepository;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
public class PaymentCallbackRepositoryAdapter implements PaymentCallbackRepository {

    private final PaymentCallbackSpringDataRepository repository;

    public PaymentCallbackRepositoryAdapter(PaymentCallbackSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public PaymentCallback save(PaymentCallback callback) {
        PaymentCallbackJpaEntity entity = toEntity(callback);
        PaymentCallbackJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<PaymentCallback> findById(UUID callbackId) {
        return repository.findById(callbackId).map(this::toDomain);
    }

    @Override
    public Optional<PaymentCallback> findByProviderAndProviderEventId(String provider, String providerEventId) {
        return repository.findByProviderAndProviderEventId(provider, providerEventId).map(this::toDomain);
    }

    @Override
    public boolean existsByProviderAndProviderEventId(String provider, String providerEventId) {
        return repository.existsByProviderAndProviderEventId(provider, providerEventId);
    }

    @Override
    public List<PaymentCallback> findUnprocessedForUpdate(int limit) {
        return repository.findUnprocessedForUpdate(limit).stream()
                .map(this::toDomain)
                .toList();
    }

    private PaymentCallbackJpaEntity toEntity(PaymentCallback domain) {
        return PaymentCallbackJpaEntity.builder()
                .callbackId(domain.getCallbackId())
                .paymentId(domain.getPaymentId())
                .provider(domain.getProvider())
                .providerEventId(domain.getProviderEventId())
                .eventType(domain.getEventType())
                .payload(domain.getPayload())
                .receivedAt(domain.getReceivedAt() != null ? domain.getReceivedAt() : Instant.now())
                .processedAt(domain.getProcessedAt())
                .processError(domain.getProcessError())
                .build();
    }

    private PaymentCallback toDomain(PaymentCallbackJpaEntity entity) {
        return PaymentCallback.builder()
                .callbackId(entity.getCallbackId())
                .paymentId(entity.getPaymentId())
                .provider(entity.getProvider())
                .providerEventId(entity.getProviderEventId())
                .eventType(entity.getEventType())
                .payload(entity.getPayload())
                .receivedAt(entity.getReceivedAt())
                .processedAt(entity.getProcessedAt())
                .processError(entity.getProcessError())
                .build();
    }
}
