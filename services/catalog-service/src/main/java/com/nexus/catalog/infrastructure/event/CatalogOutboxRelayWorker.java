package com.nexus.catalog.infrastructure.event;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

/**
 * Transactional Outbox Relay Worker for catalog-service.
 * Relays pending events from {@code catalog_svc.outbox_event} to target downstream microservices:
 * <ul>
 *   <li>{@code catalog.product_variant_created.v1}, {@code catalog.product_variant_updated.v1}
 *       -&gt; {@code fulfillment-service} (POST /api/v1/internal/events)</li>
 *   <li>{@code catalog.product_created.v1}, {@code catalog.product_updated.v1}, {@code catalog.product_deleted.v1},
 *       {@code catalog.category_mapping_requested.v1}, {@code catalog.category_mapping_reviewed.v1}
 *       -&gt; {@code notification-service} (POST /api/v1/internal/events)</li>
 * </ul>
 * Features:
 * <ul>
 *   <li>Multi-service routing matrix according to verified consumer contracts.</li>
 *   <li>Stable eventId envelope propagation matching consumer {@code InternalEventRequest}.</li>
 *   <li>Rollout safety gates per route and fixed cutoff timestamp to protect from legacy backlog flood.</li>
 *   <li>Batch partitioning (Slice A: new events, Slice B: retry events) preventing head-of-line blocking and starvation.</li>
 *   <li>Failure classification: immediate quarantine for 4xx/invalid payload/unsupported, bounded retry for 5xx/timeouts.</li>
 *   <li>Optimistic concurrency guards preventing race conditions across multi-worker instances.</li>
 * </ul>
 */
@Component
@Slf4j
public class CatalogOutboxRelayWorker {

    public static final String SOURCE_SERVICE = "catalog-service";
    public static final int DEFAULT_BATCH_SIZE = 50;
    public static final int MAX_RETRIES = 10;

    // Terminal quarantine & error tags
    public static final String TAG_UNSUPPORTED = "[UNSUPPORTED_EVENT_TYPE] ";
    public static final String TAG_PERMANENT_CLIENT = "[PERMANENT_CLIENT_ERROR] ";
    public static final String TAG_INVALID_PAYLOAD = "[INVALID_PAYLOAD] ";
    public static final String TAG_DELIVERY_EXHAUSTED = "[DELIVERY_RETRY_EXHAUSTED] ";
    public static final String TAG_TRANSIENT_RETRY = "[TRANSIENT_RETRY] ";

    // Event type constants
    public static final String EVENT_VARIANT_CREATED = "catalog.product_variant_created.v1";
    public static final String EVENT_VARIANT_UPDATED = "catalog.product_variant_updated.v1";
    public static final String VARIANT_CREATED_EVENT = EVENT_VARIANT_CREATED; // backward compatibility

    public static final Set<String> FULFILLMENT_EVENTS = Set.of(
            EVENT_VARIANT_CREATED,
            EVENT_VARIANT_UPDATED
    );

    public static final Set<String> NOTIFICATION_EVENTS = Set.of(
            "catalog.product_created.v1",
            "catalog.product_updated.v1",
            "catalog.product_deleted.v1",
            "catalog.category_mapping_requested.v1",
            "catalog.category_mapping_reviewed.v1"
    );

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final RestClient fulfillmentRestClient;
    private final RestClient notificationRestClient;
    private final String internalToken;
    private final boolean relayEnabled;
    private final int batchSize;

    // Rollout safety gates
    @Getter
    private final boolean variantCreatedRouteEnabled;
    @Getter
    private final boolean variantUpdatedRouteEnabled;
    @Getter
    private final boolean notificationRouteEnabled;
    @Getter
    private final Instant notificationCutoff;

    @Autowired
    public CatalogOutboxRelayWorker(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            @Value("${nexus.services.fulfillment.url:http://localhost:8086}") String fulfillmentUrl,
            @Value("${nexus.services.fulfillment.connect-timeout-ms:3000}") int fulfillmentConnectTimeoutMs,
            @Value("${nexus.services.fulfillment.read-timeout-ms:5000}") int fulfillmentReadTimeoutMs,
            @Value("${nexus.services.notification.url:http://localhost:8085}") String notificationUrl,
            @Value("${nexus.services.notification.connect-timeout-ms:3000}") int notificationConnectTimeoutMs,
            @Value("${nexus.services.notification.read-timeout-ms:5000}") int notificationReadTimeoutMs,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.outbox.relay-enabled:true}") boolean relayEnabled,
            @Value("${nexus.outbox.batch-size:50}") int batchSize,
            @Value("${nexus.outbox.routes.variant-created.enabled:true}") boolean variantCreatedRouteEnabled,
            @Value("${nexus.outbox.routes.variant-updated.enabled:false}") boolean variantUpdatedRouteEnabled,
            @Value("${nexus.outbox.routes.notification.enabled:false}") boolean notificationRouteEnabled,
            @Value("${nexus.outbox.routes.notification.cutoff-timestamp:}") String notificationCutoffStr
    ) {
        this(
                jdbcTemplate,
                objectMapper,
                createRestClient(fulfillmentUrl, fulfillmentConnectTimeoutMs, fulfillmentReadTimeoutMs),
                createRestClient(notificationUrl, notificationConnectTimeoutMs, notificationReadTimeoutMs),
                internalToken,
                relayEnabled,
                batchSize,
                variantCreatedRouteEnabled,
                variantUpdatedRouteEnabled,
                notificationRouteEnabled,
                parseCutoff(notificationCutoffStr)
        );
    }

    public CatalogOutboxRelayWorker(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            RestClient fulfillmentRestClient,
            RestClient notificationRestClient,
            String internalToken,
            boolean relayEnabled,
            int batchSize,
            boolean variantCreatedRouteEnabled,
            boolean variantUpdatedRouteEnabled,
            boolean notificationRouteEnabled,
            Instant notificationCutoff
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
        this.fulfillmentRestClient = fulfillmentRestClient;
        this.notificationRestClient = notificationRestClient;
        this.internalToken = internalToken;
        this.relayEnabled = relayEnabled;
        this.batchSize = batchSize > 0 ? batchSize : DEFAULT_BATCH_SIZE;
        this.variantCreatedRouteEnabled = variantCreatedRouteEnabled;
        this.variantUpdatedRouteEnabled = variantUpdatedRouteEnabled;

        // Fail-closed requirement: If notification route is enabled, it MUST have an explicit, valid non-null cutoff timestamp!
        // If cutoff is missing/null, the route fails closed (disabled) to prevent accidental historical backlog replay.
        if (notificationRouteEnabled && notificationCutoff == null) {
            log.warn("Notification route is enabled but cutoff timestamp is missing or invalid. Failing closed: notification route is DISABLED.");
            this.notificationRouteEnabled = false;
            this.notificationCutoff = null;
        } else {
            this.notificationRouteEnabled = notificationRouteEnabled;
            this.notificationCutoff = notificationCutoff;
        }
    }

    public CatalogOutboxRelayWorker(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            RestClient fulfillmentRestClient,
            RestClient notificationRestClient,
            String internalToken,
            boolean relayEnabled
    ) {
        this(
                jdbcTemplate,
                objectMapper,
                fulfillmentRestClient,
                notificationRestClient,
                internalToken,
                relayEnabled,
                DEFAULT_BATCH_SIZE,
                true,   // variantCreatedRouteEnabled
                false,  // variantUpdatedRouteEnabled
                false,  // notificationRouteEnabled
                null    // cutoff
        );
    }

    public CatalogOutboxRelayWorker(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            String fulfillmentUrl,
            String internalToken,
            boolean relayEnabled
    ) {
        this(
                jdbcTemplate,
                objectMapper,
                createRestClient(fulfillmentUrl, 3000, 5000),
                null,
                internalToken,
                relayEnabled,
                DEFAULT_BATCH_SIZE,
                true,   // variantCreatedRouteEnabled
                false,  // variantUpdatedRouteEnabled
                false,  // notificationRouteEnabled
                null    // cutoff
        );
    }

    public static RestClient createRestClient(String baseUrl, int connectTimeoutMs, int readTimeoutMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        requestFactory.setReadTimeout(Duration.ofMillis(readTimeoutMs));
        return RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }

    public static Instant parseCutoff(String cutoffStr) {
        if (cutoffStr == null || cutoffStr.isBlank() || "DISABLED".equalsIgnoreCase(cutoffStr.trim())) {
            return null; // Missing/blank cutoff -> fail closed
        }
        try {
            return Instant.parse(cutoffStr.trim());
        } catch (Exception e) {
            log.error("Invalid notification cutoff timestamp [{}] - fail closed", cutoffStr);
            return null;
        }
    }

    @Scheduled(fixedDelayString = "${nexus.outbox.relay-ms:2000}")
    public void relayPendingEvents() {
        if (!relayEnabled) {
            return;
        }

        // Batch Partitioning: Slice A (New events: retry_count = 0) up to 70%, Slice B (Retries: 0 < retry_count < 10)
        int newQuota = (int) Math.ceil(batchSize * 0.7);
        int retryQuota = batchSize - newQuota;

        List<OutboxEventRecord> newEvents = fetchPendingSlice(0, 0, newQuota);
        int remainingQuotaForRetries = batchSize - newEvents.size();
        int actualRetryLimit = Math.max(retryQuota, remainingQuotaForRetries);

        List<OutboxEventRecord> retryEvents = actualRetryLimit > 0
                ? fetchPendingSlice(1, MAX_RETRIES - 1, actualRetryLimit)
                : List.of();

        List<OutboxEventRecord> combinedBatch = new ArrayList<>(newEvents.size() + retryEvents.size());
        combinedBatch.addAll(newEvents);
        combinedBatch.addAll(retryEvents);

        if (combinedBatch.isEmpty()) {
            return;
        }

        for (OutboxEventRecord event : combinedBatch) {
            relaySingleEvent(event);
        }
    }

    public void relayPendingVariantEvents() {
        relayPendingEvents();
    }

    /**
     * Queries a slice of pending outbox events applying rollout gates directly in SQL.
     * Held events (e.g. disabled routes or notification events before cutoff) are excluded by the query,
     * ensuring they never consume batch polling capacity or increment retry_count.
     */
    private List<OutboxEventRecord> fetchPendingSlice(int minRetry, int maxRetry, int limit) {
        if (limit <= 0) {
            return List.of();
        }

        String sql;
        Object[] params;
        Timestamp cutoffTimestamp = (notificationCutoff != null) ? Timestamp.from(notificationCutoff) : new Timestamp(0);
        boolean effectiveNotificationEnabled = notificationRouteEnabled && notificationCutoff != null;

        if (minRetry == 0 && maxRetry == 0) {
            sql = """
                  SELECT id, event_type, payload, trace_id, retry_count
                  FROM outbox_event
                  WHERE published_at IS NULL
                    AND retry_count = 0
                    AND (
                      (event_type = 'catalog.product_variant_created.v1' AND ? = true)
                      OR (event_type = 'catalog.product_variant_updated.v1' AND ? = true)
                      OR (event_type IN ('catalog.product_created.v1', 'catalog.product_updated.v1', 'catalog.product_deleted.v1',
                                         'catalog.category_mapping_requested.v1', 'catalog.category_mapping_reviewed.v1')
                          AND ? = true AND created_at >= ?)
                      OR (event_type NOT IN ('catalog.product_variant_created.v1', 'catalog.product_variant_updated.v1',
                                             'catalog.product_created.v1', 'catalog.product_updated.v1', 'catalog.product_deleted.v1',
                                             'catalog.category_mapping_requested.v1', 'catalog.category_mapping_reviewed.v1'))
                    )
                  ORDER BY created_at ASC, id ASC
                  LIMIT ?
                  """;
            params = new Object[]{
                    variantCreatedRouteEnabled,
                    variantUpdatedRouteEnabled,
                    effectiveNotificationEnabled,
                    cutoffTimestamp,
                    limit
            };
        } else {
            sql = """
                  SELECT id, event_type, payload, trace_id, retry_count
                  FROM outbox_event
                  WHERE published_at IS NULL
                    AND retry_count >= ? AND retry_count <= ?
                    AND (
                      (event_type = 'catalog.product_variant_created.v1' AND ? = true)
                      OR (event_type = 'catalog.product_variant_updated.v1' AND ? = true)
                      OR (event_type IN ('catalog.product_created.v1', 'catalog.product_updated.v1', 'catalog.product_deleted.v1',
                                         'catalog.category_mapping_requested.v1', 'catalog.category_mapping_reviewed.v1')
                          AND ? = true AND created_at >= ?)
                      OR (event_type NOT IN ('catalog.product_variant_created.v1', 'catalog.product_variant_updated.v1',
                                             'catalog.product_created.v1', 'catalog.product_updated.v1', 'catalog.product_deleted.v1',
                                             'catalog.category_mapping_requested.v1', 'catalog.category_mapping_reviewed.v1'))
                    )
                  ORDER BY retry_count ASC, created_at ASC, id ASC
                  LIMIT ?
                  """;
            params = new Object[]{
                    minRetry,
                    maxRetry,
                    variantCreatedRouteEnabled,
                    variantUpdatedRouteEnabled,
                    effectiveNotificationEnabled,
                    cutoffTimestamp,
                    limit
            };
        }

        return jdbcTemplate.query(sql, this::mapRow, params);
    }

    public void relaySingleEvent(OutboxEventRecord event) {
        RestClient targetClient = resolveClient(event.eventType());
        if (targetClient == null) {
            String errorMsg = TAG_UNSUPPORTED + "No registered consumer for event_type [" + event.eventType() + "]";
            log.warn("Catalog outbox event [{}] of type [{}] has no registered consumer. Quarantining: {}",
                    event.id(), event.eventType(), errorMsg);
            jdbcTemplate.update(
                    """
                    UPDATE outbox_event
                    SET retry_count = ?, last_error = ?
                    WHERE id = ? AND published_at IS NULL
                    """,
                    MAX_RETRIES,
                    errorMsg,
                    event.id()
            );
            return;
        }

        Map<String, Object> payloadMap;
        try {
            payloadMap = objectMapper.readValue(
                    event.payload(),
                    new TypeReference<>() {}
            );
        } catch (Exception jsonEx) {
            String errorMsg = TAG_INVALID_PAYLOAD + jsonEx.getMessage();
            log.error("Catalog outbox event [{}] has unparseable JSON payload. Quarantining: {}",
                    event.id(), errorMsg);
            jdbcTemplate.update(
                    """
                    UPDATE outbox_event
                    SET retry_count = ?, last_error = ?
                    WHERE id = ? AND published_at IS NULL
                    """,
                    MAX_RETRIES,
                    errorMsg,
                    event.id()
            );
            return;
        }

        try {
            Map<String, Object> body = new HashMap<>();
            body.put("eventId", event.id()); // Stable Event ID from Outbox PK
            body.put("eventType", event.eventType());
            body.put("sourceService", SOURCE_SERVICE);
            body.put("payload", payloadMap);
            if (event.traceId() != null) {
                body.put("traceId", event.traceId());
            }

            targetClient.post()
                    .uri("/api/v1/internal/events")
                    .header("X-Internal-Token", internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();

            // Optimistic concurrency guard: only mark published if not already marked
            jdbcTemplate.update(
                    """
                    UPDATE outbox_event
                    SET published_at = CURRENT_TIMESTAMP, last_error = NULL
                    WHERE id = ? AND published_at IS NULL
                    """,
                    event.id()
            );
            log.info("Relayed catalog outbox event [{}] of type [{}] successfully",
                    event.id(), event.eventType());

        } catch (HttpStatusCodeException httpEx) {
            int statusCode = httpEx.getStatusCode().value();
            boolean isPermanentClientError = (statusCode >= 400 && statusCode < 500 && statusCode != 429);

            if (isPermanentClientError) {
                // Permanent 4xx (400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found): Terminal quarantine marker
                String errorMsg = TAG_PERMANENT_CLIENT + "HTTP " + statusCode + ": " + httpEx.getResponseBodyAsString();
                log.error("Catalog outbox event [{}] failed with permanent client error HTTP {}. Quarantining: {}",
                        event.id(), statusCode, errorMsg);
                jdbcTemplate.update(
                        """
                        UPDATE outbox_event
                        SET retry_count = ?, last_error = ?
                        WHERE id = ? AND published_at IS NULL
                        """,
                        MAX_RETRIES,
                        errorMsg,
                        event.id()
                );
            } else {
                // Transient 5xx or 429
                handleTransientFailure(event, "HTTP " + statusCode + ": " + httpEx.getMessage());
            }
        } catch (ResourceAccessException ioEx) {
            // Network I/O timeout, connection refused
            handleTransientFailure(event, "Network I/O error: " + ioEx.getMessage());
        } catch (Exception ex) {
            handleTransientFailure(event, ex.getMessage());
        }
    }

    private void handleTransientFailure(OutboxEventRecord event, String errorDetail) {
        int newRetryCount = event.retryCount() + 1;
        String errorMsg;

        if (newRetryCount >= MAX_RETRIES) {
            errorMsg = TAG_DELIVERY_EXHAUSTED + errorDetail;
            log.error("ALERT [DLQ]: Catalog outbox event [{}] of type [{}] exhausted max retries ({}). Last error: {}",
                    event.id(), event.eventType(), MAX_RETRIES, errorMsg);
        } else {
            errorMsg = TAG_TRANSIENT_RETRY + "(attempt " + newRetryCount + "/" + MAX_RETRIES + "): " + errorDetail;
            log.warn("Transient failure relaying catalog outbox event [{}] of type [{}] (attempt {}/{}): {}",
                    event.id(), event.eventType(), newRetryCount, MAX_RETRIES, errorDetail);
        }

        // Optimistic concurrency guard: only update failure state if not published by a concurrent worker
        // and only increment if not already in terminal quarantine (retry_count < 10)
        jdbcTemplate.update(
                """
                UPDATE outbox_event
                SET retry_count = retry_count + 1, last_error = ?
                WHERE id = ? AND published_at IS NULL AND retry_count < 10
                """,
                errorMsg,
                event.id()
        );
    }

    public boolean isNotificationRouteEnabled() {
        return notificationRouteEnabled;
    }

    public Instant getNotificationCutoff() {
        return notificationCutoff;
    }

    public RestClient resolveClient(String eventType) {
        if (eventType == null) {
            return null;
        }
        if (FULFILLMENT_EVENTS.contains(eventType)) {
            return fulfillmentRestClient;
        }
        if (NOTIFICATION_EVENTS.contains(eventType)) {
            return notificationRestClient;
        }
        return null;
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
