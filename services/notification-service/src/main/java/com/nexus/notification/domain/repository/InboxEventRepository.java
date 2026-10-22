package com.nexus.notification.domain.repository;

import com.nexus.notification.domain.model.InboxEvent;
import java.util.Optional;
import java.util.UUID;

public interface InboxEventRepository {
    boolean existsById(UUID eventId);
    InboxEvent save(InboxEvent inboxEvent);
    Optional<InboxEvent> findById(UUID eventId);
}
