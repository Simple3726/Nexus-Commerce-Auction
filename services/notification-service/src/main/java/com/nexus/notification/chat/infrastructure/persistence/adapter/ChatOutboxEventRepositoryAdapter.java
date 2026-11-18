package com.nexus.notification.chat.infrastructure.persistence.adapter;

import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
import com.nexus.notification.chat.domain.model.ChatOutboxEventType;
import com.nexus.notification.chat.domain.model.ChatOutboxStatus;
import com.nexus.notification.chat.domain.repository.ChatOutboxEventRepository;
import com.nexus.notification.chat.infrastructure.persistence.entity.ChatOutboxEventJpaEntity;
import com.nexus.notification.chat.infrastructure.persistence.repository.ChatOutboxEventSpringDataRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class ChatOutboxEventRepositoryAdapter implements ChatOutboxEventRepository {

    private final ChatOutboxEventSpringDataRepository repository;

    public ChatOutboxEventRepositoryAdapter(ChatOutboxEventSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional
    public ChatOutboxEvent save(ChatOutboxEvent event) {
        ChatOutboxEventJpaEntity entity = ChatOutboxEventJpaEntity.builder()
                .eventId(event.getEventId())
                .conversationId(event.getConversationId())
                .messageId(event.getMessageId())
                .eventType(event.getEventType().name())
                .payload(event.getPayloadJson())
                .status(event.getStatus().name())
                .claimOwner(event.getClaimOwner())
                .leaseUntil(event.getLeaseUntil())
                .retryCount(event.getRetryCount())
                .nextRetryAt(event.getNextRetryAt())
                .lastError(event.getLastError())
                .createdAt(event.getCreatedAt())
                .publishedAt(event.getPublishedAt())
                .build();
        return toDomain(repository.saveAndFlush(entity));
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ChatOutboxEvent> findById(UUID eventId) {
        return repository.findById(eventId).map(this::toDomain);
    }

    @Override
    @Transactional
    public Optional<ChatOutboxEvent> claimForProcessing(
            UUID eventId,
            String claimOwner,
            Instant now,
            Duration leaseDuration
    ) {
        Instant ts = now != null ? now : Instant.now();
        Instant leaseUntil = ts.plus(leaseDuration != null ? leaseDuration : ChatOutboxEvent.DEFAULT_LEASE_DURATION);
        return repository.claimSingleForProcessing(eventId, claimOwner, ts, leaseUntil).map(this::toDomain);
    }

    @Override
    @Transactional
    public List<ChatOutboxEvent> claimBatchForProcessing(
            String claimOwner,
            Instant now,
            Duration leaseDuration,
            int batchSize
    ) {
        Instant ts = now != null ? now : Instant.now();
        Instant leaseUntil = ts.plus(leaseDuration != null ? leaseDuration : ChatOutboxEvent.DEFAULT_LEASE_DURATION);
        return repository.claimBatchForProcessing(claimOwner, ts, leaseUntil, batchSize).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    @Transactional
    public boolean markPublished(UUID eventId, String claimOwner, Instant publishedAt) {
        Instant ts = publishedAt != null ? publishedAt : Instant.now();
        return repository.markPublishedIfOwnerMatches(eventId, claimOwner, ts) > 0;
    }

    @Override
    @Transactional
    public boolean releaseForRetryOrFail(UUID eventId, String claimOwner, String lastError, Instant now) {
        Instant ts = now != null ? now : Instant.now();
        return repository.releaseLeaseForRetryOrFail(
                eventId,
                claimOwner,
                lastError,
                ts,
                ChatOutboxEvent.MAX_RETRIES
        ) > 0;
    }

    @Override
    @Transactional
    public boolean markPermanentFailed(UUID eventId, String claimOwner, String lastError) {
        return repository.markPermanentFailedIfOwnerMatches(eventId, claimOwner, lastError) > 0;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<ChatOutboxStatus, Long> countByStatus() {
        Map<ChatOutboxStatus, Long> counts = new EnumMap<>(ChatOutboxStatus.class);
        for (ChatOutboxStatus status : ChatOutboxStatus.values()) {
            counts.put(status, 0L);
        }
        for (Object[] row : repository.countGroupedByStatus()) {
            if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                ChatOutboxStatus status = ChatOutboxStatus.valueOf(row[0].toString());
                counts.put(status, ((Number) row[1]).longValue());
            }
        }
        return counts;
    }

    private ChatOutboxEvent toDomain(ChatOutboxEventJpaEntity entity) {
        return ChatOutboxEvent.reconstitute(
                entity.getEventId(),
                entity.getConversationId(),
                entity.getMessageId(),
                ChatOutboxEventType.valueOf(entity.getEventType()),
                entity.getPayload(),
                ChatOutboxStatus.valueOf(entity.getStatus()),
                entity.getClaimOwner(),
                entity.getLeaseUntil(),
                entity.getRetryCount(),
                entity.getNextRetryAt(),
                entity.getLastError(),
                entity.getCreatedAt(),
                entity.getPublishedAt()
        );
    }
}
