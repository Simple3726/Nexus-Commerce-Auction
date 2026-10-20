package com.nexus.fulfillment.infrastructure.event;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.fulfillment.application.port.DomainEventPublisher;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Triển khai DomainEventPublisher cho fulfillment-service tuân thủ Transactional Outbox (ADR-0001).
 */
@Component
public class OutboxEventPublisher implements DomainEventPublisher {

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public OutboxEventPublisher(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Override
    public void publish(String aggregateType, String aggregateId, String eventType, Object payload) {
        String payloadJson;
        try {
            payloadJson = mapper.writeValueAsString(payload);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize event payload: " + eventType, e);
        }

        jdbc.update("""
            INSERT INTO outbox_event
                (id, event_type, aggregate_type, aggregate_id, payload, trace_id)
            VALUES
                (?, ?, ?, ?::uuid, ?::jsonb, ?)
            """,
            UUID.randomUUID(),
            eventType,
            aggregateType,
            aggregateId,
            payloadJson,
            org.slf4j.MDC.get(com.nexus.common.logging.TraceIdFilter.MDC_KEY)
        );
    }
}
