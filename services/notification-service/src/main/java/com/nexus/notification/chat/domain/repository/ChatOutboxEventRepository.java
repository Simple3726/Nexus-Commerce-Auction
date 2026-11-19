package com.nexus.notification.chat.domain.repository;

import com.nexus.notification.chat.domain.model.ChatOutboxEvent;
import com.nexus.notification.chat.domain.model.ChatOutboxStatus;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Domain repository port for lease-based {@link ChatOutboxEvent} persistence.
 */
public interface ChatOutboxEventRepository {

    ChatOutboxEvent save(ChatOutboxEvent event);

    Optional<ChatOutboxEvent> findById(UUID eventId);

    Optional<ChatOutboxEvent> claimForProcessing(UUID eventId, String claimOwner, Instant now, Duration leaseDuration);

    List<ChatOutboxEvent> claimBatchForProcessing(String claimOwner, Instant now, Duration leaseDuration, int batchSize);

    boolean markPublished(UUID eventId, String claimOwner, Instant publishedAt);

    boolean releaseForRetryOrFail(UUID eventId, String claimOwner, String lastError, Instant now);

    boolean markPermanentFailed(UUID eventId, String claimOwner, String lastError);

    Map<ChatOutboxStatus, Long> countByStatus();
}
