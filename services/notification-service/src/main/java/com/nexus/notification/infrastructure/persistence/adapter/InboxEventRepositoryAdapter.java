package com.nexus.notification.infrastructure.persistence.adapter;

import com.nexus.notification.domain.model.InboxEvent;
import com.nexus.notification.domain.repository.InboxEventRepository;
import com.nexus.notification.infrastructure.persistence.entity.InboxEventJpaEntity;
import com.nexus.notification.infrastructure.persistence.repository.InboxEventSpringDataRepository;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class InboxEventRepositoryAdapter implements InboxEventRepository {

    private final InboxEventSpringDataRepository repository;

    public InboxEventRepositoryAdapter(InboxEventSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public boolean existsById(UUID eventId) {
        return repository.existsById(eventId);
    }

    @Override
    public InboxEvent save(InboxEvent inboxEvent) {
        InboxEventJpaEntity entity = InboxEventJpaEntity.builder()
                .eventId(inboxEvent.getEventId())
                .eventType(inboxEvent.getEventType())
                .sourceService(inboxEvent.getSourceService())
                .payload(inboxEvent.getPayload())
                .traceId(inboxEvent.getTraceId())
                .status(inboxEvent.getStatus() != null ? inboxEvent.getStatus() : "RECEIVED")
                .retryCount(inboxEvent.getRetryCount())
                .lastError(inboxEvent.getLastError())
                .receivedAt(inboxEvent.getReceivedAt() != null ? inboxEvent.getReceivedAt() : Instant.now())
                .processedAt(inboxEvent.getProcessedAt())
                .build();

        InboxEventJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<InboxEvent> findById(UUID eventId) {
        return repository.findById(eventId).map(this::toDomain);
    }

    private InboxEvent toDomain(InboxEventJpaEntity entity) {
        return InboxEvent.builder()
                .eventId(entity.getEventId())
                .eventType(entity.getEventType())
                .sourceService(entity.getSourceService())
                .payload(entity.getPayload())
                .traceId(entity.getTraceId())
                .status(entity.getStatus())
                .retryCount(entity.getRetryCount())
                .lastError(entity.getLastError())
                .receivedAt(entity.getReceivedAt())
                .processedAt(entity.getProcessedAt())
                .build();
    }
}
