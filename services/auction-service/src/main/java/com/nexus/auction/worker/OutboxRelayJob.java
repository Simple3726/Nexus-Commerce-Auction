package com.nexus.auction.worker;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Đọc outbox_event PENDING -> gọi REST của Notification Service (POST /api/v1/internal/events) -> mark published_at (có retry). */
@Component
public class OutboxRelayJob {
    private static final Logger log = LoggerFactory.getLogger(OutboxRelayJob.class);

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final String internalToken;
    private final boolean relayEnabled;

    public OutboxRelayJob(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            @Value("${nexus.services.notification.url:http://localhost:8085}") String notificationUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.worker.outbox-relay-enabled:true}") boolean relayEnabled
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
        this.internalToken = internalToken;
        this.relayEnabled = relayEnabled;
        this.restClient = RestClient.builder()
                .baseUrl(notificationUrl)
                .build();
    }

    @Scheduled(fixedDelayString = "${nexus.worker.outbox-relay-ms:1000}")
    public void relay() {
        if (!relayEnabled) {
            return;
        }

        List<OutboxEventRecord> pending = jdbcTemplate.query(
                """
                SELECT id, event_type, payload, trace_id, retry_count
                FROM outbox_event
                WHERE published_at IS NULL AND retry_count < 10
                ORDER BY created_at ASC
                LIMIT 50
                """,
                this::mapRow
        );

        if (pending.isEmpty()) {
            return;
        }

        log.debug("Found [{}] pending outbox event(s) to relay from auction-service", pending.size());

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
            body.put("sourceService", "auction-service");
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

            log.info("Relayed outbox event [{}] of type [{}] to notification-service", event.id(), event.eventType());
        } catch (Exception e) {
            log.warn("Failed to relay outbox event [{}] of type [{}]: {}", event.id(), event.eventType(), e.getMessage());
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
