package com.nexus.auction.infrastructure.event;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Transactional Outbox: ghi event cùng transaction với dữ liệu; OutboxRelayJob đẩy đi sau. */
@Component
public class OutboxEventPublisher implements DomainEventPublisher {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public OutboxEventPublisher(JdbcTemplate jdbc, ObjectMapper mapper) { this.jdbc = jdbc; this.mapper = mapper; }

    @Override
    public void publish(String aggregateType, String aggregateId, String eventType, Object payload) {
        try {
            UUID aggUuid;
            try {
                aggUuid = UUID.fromString(aggregateId);
            } catch (Exception e) {
                aggUuid = UUID.randomUUID();
            }
            jdbc.update("""
                INSERT INTO outbox_event (id, aggregate_type, aggregate_id, event_type, payload)
                VALUES (?, ?, ?, ?, ?::jsonb)""",
                    UUID.randomUUID(), aggregateType, aggUuid, eventType, mapper.writeValueAsString(payload));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize event " + eventType, e);
        }
    }
}
