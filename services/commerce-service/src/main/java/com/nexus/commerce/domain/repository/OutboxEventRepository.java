package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.OutboxEvent;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OutboxEventRepository {

    OutboxEvent save(OutboxEvent outboxEvent);

    Optional<OutboxEvent> findById(UUID id);

    List<OutboxEvent> findPendingEvents(int limit);
}
