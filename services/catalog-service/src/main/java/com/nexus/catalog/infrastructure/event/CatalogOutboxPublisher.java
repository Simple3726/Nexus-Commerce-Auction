package com.nexus.catalog.infrastructure.event;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class CatalogOutboxPublisher {

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public void publish(String eventType, UUID aggregateId, Object payload) {
        publish("PRODUCT", eventType, aggregateId, payload);
    }

    public void publish(String aggregateType, String eventType, UUID aggregateId, Object payload) {
        try {
            mapper.findAndRegisterModules();
            String jsonPayload = mapper.writeValueAsString(payload);
            String traceId = MDC.get("traceId");
            UUID eventId = UUID.randomUUID();

            String sql = "INSERT INTO outbox_event (id, event_type, aggregate_type, aggregate_id, payload, trace_id, created_at) " +
                         "VALUES (?, ?, ?, ?, ?::jsonb, ?, now())";

            jdbc.update(sql, eventId, eventType, aggregateType, aggregateId, jsonPayload, traceId);
            log.debug("Outbox event published: eventId={}, aggregateType={}, type={}, aggregateId={}",
                    eventId, aggregateType, eventType, aggregateId);
        } catch (JsonProcessingException e) {
            log.error("Failed to serialize outbox payload for aggregateType={}, eventType={}", aggregateType, eventType, e);
            throw new IllegalStateException("Could not serialize event payload", e);
        } catch (Exception e) {
            log.warn("Failed to publish outbox event: {}", e.getMessage());
            throw new IllegalStateException("Failed to publish outbox event", e);
        }
    }
}
