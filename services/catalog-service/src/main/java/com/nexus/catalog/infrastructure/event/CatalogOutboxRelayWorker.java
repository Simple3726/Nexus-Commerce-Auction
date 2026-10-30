package com.nexus.catalog.infrastructure.event;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Relays pending {@code catalog.product_variant_created.v1} outbox events from catalog-service
 * to fulfillment-service so initial inventory and stock movement records are initialized.
 */
@Component
@Slf4j
public class CatalogOutboxRelayWorker {

    public static final String VARIANT_CREATED_EVENT = "catalog.product_variant_created.v1";

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final String internalToken;
    private final boolean relayEnabled;

    public CatalogOutboxRelayWorker(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            @Value("${nexus.services.fulfillment.url:http://localhost:8086}") String fulfillmentUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.outbox.relay-enabled:true}") boolean relayEnabled
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
        this.internalToken = internalToken;
        this.relayEnabled = relayEnabled;
        this.restClient = RestClient.builder()
                .baseUrl(fulfillmentUrl)
                .build();
    }

    @Scheduled(fixedDelayString = "${nexus.outbox.relay-ms:2000}")
    public void relayPendingVariantEvents() {
        if (!relayEnabled) {
            return;
        }

        List<OutboxEventRecord> pending = jdbcTemplate.query(
                """
                SELECT id, event_type, payload, trace_id, retry_count
                FROM outbox_event
                WHERE published_at IS NULL
                  AND event_type = ?
                  AND retry_count < 10
                ORDER BY created_at ASC
                LIMIT 50
                """,
                this::mapRow,
                VARIANT_CREATED_EVENT
        );

        for (OutboxEventRecord event : pending) {
            relaySingleEvent(event);
        }
    }

    public void relaySingleEvent(OutboxEventRecord event) {
        try {
            Map<String, Object> payloadMap = objectMapper.readValue(
                    event.payload(),
                    new TypeReference<>() {}
            );

            Map<String, Object> body = new HashMap<>();
            body.put("eventId", event.id());
            body.put("eventType", event.eventType());
            body.put("sourceService", "catalog-service");
            body.put("payload", payloadMap);
            if (event.traceId() != null) {
                body.put("traceId", event.traceId());
            }

            restClient.post()
                    .uri("/api/v1/internal/events")
                    .header("X-Internal-Token", internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();

            jdbcTemplate.update(
                    """
                    UPDATE outbox_event
                    SET published_at = CURRENT_TIMESTAMP, last_error = NULL
                    WHERE id = ?
                    """,
                    event.id()
            );
            log.info("Relayed catalog outbox event [{}] of type [{}] to fulfillment-service",
                    event.id(), event.eventType());
        } catch (Exception e) {
            log.warn("Failed to relay catalog outbox event [{}] of type [{}]: {}",
                    event.id(), event.eventType(), e.getMessage());
            jdbcTemplate.update(
                    """
                    UPDATE outbox_event
                    SET retry_count = retry_count + 1, last_error = ?
                    WHERE id = ?
                    """,
                    e.getMessage(),
                    event.id()
            );
        }
    }

    private OutboxEventRecord mapRow(ResultSet rs, int rowNum) throws SQLException {
        return new OutboxEventRecord(
                rs.getObject("id", UUID.class),
                rs.getString("event_type"),
                rs.getString("payload"),
                rs.getString("trace_id"),
                rs.getInt("retry_count")
        );
    }

    public record OutboxEventRecord(
            UUID id,
            String eventType,
            String payload,
            String traceId,
            int retryCount
    ) {}
}

