package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import com.nexus.commerce.infrastructure.persistence.entity.OutboxEventJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.OutboxEventSpringDataRepository;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
public class OutboxEventRepositoryAdapter implements OutboxEventRepository {

    private final OutboxEventSpringDataRepository repository;

    public OutboxEventRepositoryAdapter(OutboxEventSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public OutboxEvent save(OutboxEvent outboxEvent) {
        OutboxEventJpaEntity entity = toEntity(outboxEvent);
        OutboxEventJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<OutboxEvent> findById(UUID id) {
        return repository.findById(id).map(this::toDomain);
    }

    @Override
    public List<OutboxEvent> findPendingEvents(int limit) {
        return repository.findPendingEventsForUpdate(limit).stream()
                .map(this::toDomain)
                .toList();
    }

    private OutboxEventJpaEntity toEntity(OutboxEvent domain) {
        return OutboxEventJpaEntity.builder()
                .id(domain.getId() != null ? domain.getId() : UUID.randomUUID())
                .eventType(domain.getEventType())
                .aggregateType(domain.getAggregateType())
                .aggregateId(domain.getAggregateId())
                .payload(domain.getPayload())
                .traceId(domain.getTraceId())
                .retryCount(domain.getRetryCount())
                .lastError(domain.getLastError())
                .createdAt(domain.getCreatedAt() != null ? domain.getCreatedAt() : Instant.now())
                .publishedAt(domain.getPublishedAt())
                .build();
    }

    private OutboxEvent toDomain(OutboxEventJpaEntity entity) {
        return OutboxEvent.builder()
                .id(entity.getId())
                .eventType(entity.getEventType())
                .aggregateType(entity.getAggregateType())
                .aggregateId(entity.getAggregateId())
                .payload(entity.getPayload())
                .traceId(entity.getTraceId())
                .retryCount(entity.getRetryCount())
                .lastError(entity.getLastError())
                .createdAt(entity.getCreatedAt())
                .publishedAt(entity.getPublishedAt())
                .build();
    }
}
