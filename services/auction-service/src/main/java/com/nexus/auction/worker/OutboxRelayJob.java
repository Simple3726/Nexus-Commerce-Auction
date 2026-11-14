package com.nexus.auction.worker;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Transactional Outbox Relay Job (kèm Exponential Backoff, Dead Letter Queue - DLQ & Multi-service Routing).
 * <ul>
 *   <li>Mọi sự kiện {@code auction.*} -> chuyển tiếp sang {@code notification-service} (POST /api/v1/internal/events).</li>
 *   <li>Sự kiện {@code auction.settled.v1}, {@code auction.cancelled.v1}, {@code auction.payment.timeout.v1}
 *       -> chuyển tiếp sang {@code commerce-service} để tạo/hủy Order bất đồng bộ (tuân thủ SRS 3.5.3.4).</li>
 *   <li>Sự kiện {@code auction.failed.v1}, {@code auction.cancelled.v1}, {@code auction.payment.timeout.v1}, {@code auction.completed.v1}
 *       -> chuyển tiếp sang {@code fulfillment-service} để release hoặc commit tồn kho (BR-03, SRS 3.6.1.16).</li>
 * </ul>
 */
@Component
public class OutboxRelayJob {
    private static final Logger log = LoggerFactory.getLogger(OutboxRelayJob.class);

    private static final String SOURCE_SERVICE = "auction-service";
    private static final int BATCH_SIZE = 50;
    public static final int MAX_RETRIES = 10;
    public static final long MAX_BACKOFF_SECONDS = 300L;
    public static final String DLQ_PREFIX = "[DLQ_MAX_RETRIES_EXCEEDED] ";

    private static final Set<String> COMMERCE_ROUTED_EVENTS = Set.of(
            "auction.settled.v1",
            "auction.cancelled.v1",
            "auction.payment.timeout.v1"
    );

    private static final Set<String> USER_ROUTED_EVENTS = Set.of(
            "auction.payment.timeout.v1"
    );

    private static final Set<String> INVENTORY_RELEASE_EVENTS = Set.of(
            "auction.failed.v1",
            "auction.cancelled.v1",
            "auction.payment.timeout.v1"
    );

    private static final String INVENTORY_COMMIT_EVENT = "auction.completed.v1";

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final RestClient notificationRestClient;
    private final RestClient commerceRestClient;
    private final RestClient fulfillmentRestClient;
    private final RestClient userRestClient;
    private final String internalToken;
    private final boolean relayEnabled;
    private final boolean userRouteEnabled;
    private final Instant userRouteCutoff;
    private final Map<UUID, Instant> nextRetryAtMap = new ConcurrentHashMap<>();

    @Autowired
    public OutboxRelayJob(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            @Value("${nexus.services.notification.url:http://localhost:8085}") String notificationUrl,
            @Value("${nexus.services.commerce.url:http://localhost:8083}") String commerceUrl,
            @Value("${nexus.services.fulfillment.url:http://localhost:8086}") String fulfillmentUrl,
            @Value("${nexus.services.user.url:http://localhost:8081}") String userUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.worker.outbox-relay-enabled:true}") boolean relayEnabled,
            @Value("${nexus.outbox.routes.user.enabled:${nexus.auction.outbox.routes.user.enabled:false}}") boolean userRouteEnabled,
            @Value("${nexus.outbox.routes.user.cutoff-timestamp:${nexus.auction.outbox.routes.user.cutoff-timestamp:}}") String userCutoffStr
    ) {
        this(
                jdbcTemplate,
                objectMapper,
                RestClient.builder().baseUrl(notificationUrl).build(),
                RestClient.builder().baseUrl(commerceUrl).build(),
                RestClient.builder().baseUrl(fulfillmentUrl).build(),
                RestClient.builder().baseUrl(userUrl).build(),
                internalToken,
                relayEnabled,
                userRouteEnabled,
                userCutoffStr
        );
    }

    public OutboxRelayJob(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            String notificationUrl,
            String internalToken,
            boolean relayEnabled
    ) {
        this(
                jdbcTemplate,
                objectMapper,
                RestClient.builder().baseUrl(notificationUrl).build(),
                null,
                null,
                null,
                internalToken,
                relayEnabled,
                false,
                null
        );
    }

    public OutboxRelayJob(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            RestClient notificationRestClient,
            RestClient commerceRestClient,
            RestClient fulfillmentRestClient,
            String internalToken,
            boolean relayEnabled
    ) {
        this(
                jdbcTemplate,
                objectMapper,
                notificationRestClient,
                commerceRestClient,
                fulfillmentRestClient,
                null,
                internalToken,
                relayEnabled,
                false,
                null
        );
    }

    public OutboxRelayJob(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            RestClient notificationRestClient,
            RestClient commerceRestClient,
            RestClient fulfillmentRestClient,
            RestClient userRestClient,
            String internalToken,
            boolean relayEnabled
    ) {
        this(
                jdbcTemplate,
                objectMapper,
                notificationRestClient,
                commerceRestClient,
                fulfillmentRestClient,
                userRestClient,
                internalToken,
                relayEnabled,
                true,
                Instant.EPOCH.toString()
        );
    }

    public OutboxRelayJob(
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            RestClient notificationRestClient,
            RestClient commerceRestClient,
            RestClient fulfillmentRestClient,
            RestClient userRestClient,
            String internalToken,
            boolean relayEnabled,
            boolean userRouteEnabled,
            String userCutoffStr
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
        this.notificationRestClient = notificationRestClient;
        this.commerceRestClient = commerceRestClient;
        this.fulfillmentRestClient = fulfillmentRestClient;
        this.userRestClient = userRestClient;
        this.internalToken = internalToken;
        this.relayEnabled = relayEnabled;

        Instant parsedCutoff = null;
        if (userCutoffStr != null && !userCutoffStr.isBlank() && !"DISABLED".equalsIgnoreCase(userCutoffStr.trim())) {
            try {
                parsedCutoff = Instant.parse(userCutoffStr.trim());
            } catch (Exception e) {
                log.error("Invalid user route cutoff timestamp [{}] - fail closed", userCutoffStr);
            }
        }
        this.userRouteCutoff = parsedCutoff;
        if (userRouteEnabled && this.userRouteCutoff == null) {
            log.warn("User route is enabled but cutoff timestamp is missing or invalid. Failing closed: user route is DISABLED.");
            this.userRouteEnabled = false;
        } else {
            this.userRouteEnabled = userRouteEnabled;
        }
    }

    @Scheduled(fixedDelayString = "${nexus.worker.outbox-relay-ms:1000}")
    public void relay() {
        if (!relayEnabled) {
            return;
        }

        List<OutboxEventRecord> pending = jdbcTemplate.query(
                """
                SELECT id, event_type, payload, trace_id, retry_count, created_at
                FROM outbox_event
                WHERE published_at IS NULL AND retry_count < ?
                ORDER BY retry_count ASC, created_at ASC, id ASC
                LIMIT ?
                """,
                this::mapRow,
                MAX_RETRIES,
                BATCH_SIZE
        );

        if (pending.isEmpty()) {
            return;
        }

        log.debug("Found [{}] pending outbox event(s) to relay from auction-service", pending.size());

        Instant now = Instant.now();
        for (OutboxEventRecord event : pending) {
            if (!isReadyForRetry(event, now)) {
                continue;
            }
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
            body.put("sourceService", SOURCE_SERVICE);
            body.put("payload", payloadMap);
            if (event.traceId() != null) {
                body.put("traceId", event.traceId());
            }

            // 1. Chuyển tiếp mọi sự kiện đấu giá sang notification-service
            if (notificationRestClient != null) {
                postToInternalEvents(notificationRestClient, body);
            }

            // 2. Chuyển tiếp sang commerce-service để tạo/hủy Order bất đồng bộ (SRS 3.5.3.4)
            if (commerceRestClient != null && COMMERCE_ROUTED_EVENTS.contains(event.eventType())) {
                postToInternalEvents(commerceRestClient, body);
            }

            // 3. Chuyển tiếp sang fulfillment-service để commit hoặc release tồn kho (BR-03, SRS 3.6.1.16)
            if (fulfillmentRestClient != null) {
                relayInventoryLifecycleIfNeeded(event.eventType(), payloadMap, body);
            }

            // 4. Chuyển tiếp sự kiện quá hạn thanh toán sang user-service để trừ điểm uy tín (BR-14)
            if (USER_ROUTED_EVENTS.contains(event.eventType())) {
                boolean isEligible = isEligibleForUserRoute(event);
                if (isEligible) {
                    if (!userRouteEnabled) {
                        throw new IllegalStateException("User destination is required for eligible event [" + event.id()
                                + "] created at [" + event.createdAt() + "], but userRouteEnabled is false. Holding event for delivery.");
                    }
                    if (userRestClient == null) {
                        throw new IllegalStateException("User service REST client is not configured for required routing of event: " + event.eventType());
                    }
                    postToUserEvents(userRestClient, body);
                } else {
                    log.info("Skipping user route for legacy historical event [{}] created at {} before cutoff {}",
                            event.id(), event.createdAt(), userRouteCutoff);
                }
            }

            jdbcTemplate.update(
                    """
                    UPDATE outbox_event
                    SET published_at = CURRENT_TIMESTAMP, last_error = NULL
                    WHERE id = ? AND published_at IS NULL
                    """,
                    event.id()
            );
            nextRetryAtMap.remove(event.id());

            log.info("Relayed outbox event [{}] of type [{}] successfully", event.id(), event.eventType());
        } catch (Exception e) {
            int newRetryCount = event.retryCount() + 1;
            String errorMsg;

            if (newRetryCount >= MAX_RETRIES) {
                errorMsg = DLQ_PREFIX + e.getMessage();
                nextRetryAtMap.remove(event.id());
                log.error("ALERT [DLQ]: Outbox event [{}] of type [{}] exhausted max retries ({}) and moved to Dead Letter Queue. Last error: {}",
                        event.id(), event.eventType(), MAX_RETRIES, e.getMessage());
            } else {
                long backoffSeconds = calculateBackoffSeconds(newRetryCount);
                Instant nextRetryAt = Instant.now().plusSeconds(backoffSeconds);
                nextRetryAtMap.put(event.id(), nextRetryAt);
                errorMsg = e.getMessage();
                log.warn("Failed to relay outbox event [{}] of type [{}] (attempt {}/{}). Next retry in {}s: {}",
                        event.id(), event.eventType(), newRetryCount, MAX_RETRIES, backoffSeconds, e.getMessage());
            }

            jdbcTemplate.update(
                    """
                    UPDATE outbox_event
                    SET retry_count = ?, last_error = ?
                    WHERE id = ? AND published_at IS NULL
                    """,
                    newRetryCount,
                    errorMsg,
                    event.id()
            );
        }
    }

    private void relayInventoryLifecycleIfNeeded(
            String eventType,
            Map<String, Object> payloadMap,
            Map<String, Object> body
    ) {
        boolean isRelease = INVENTORY_RELEASE_EVENTS.contains(eventType);
        boolean isCommit = INVENTORY_COMMIT_EVENT.equals(eventType);
        if (!isRelease && !isCommit) {
            return;
        }

        postToInternalEvents(fulfillmentRestClient, body);

        Object rawResId = payloadMap.get("reservationId");
        if (rawResId == null) {
            rawResId = payloadMap.get("inventoryReservationId");
        }
        if (rawResId == null) {
            return;
        }
        String reservationId = rawResId.toString().trim();
        if (reservationId.isEmpty() || reservationId.startsWith("RES-LOCAL-")) {
            return;
        }

        String action = isCommit ? "commit" : "release";
        fulfillmentRestClient.post()
                .uri("/api/v1/internal/inventory/reservations/{id}/{action}", reservationId, action)
                .header("X-Internal-Token", internalToken)
                .contentType(MediaType.APPLICATION_JSON)
                .retrieve()
                .toBodilessEntity();
    }

    boolean isReadyForRetry(OutboxEventRecord event, Instant now) {
        if (event.retryCount() >= MAX_RETRIES) {
            return false;
        }
        Instant nextRetryAt = nextRetryAtMap.get(event.id());
        return nextRetryAt == null || !now.isBefore(nextRetryAt);
    }

    static long calculateBackoffSeconds(int retryCount) {
        long delay = (1L << Math.min(retryCount, 10)) * 2L;
        return Math.min(MAX_BACKOFF_SECONDS, delay);
    }

    private void postToInternalEvents(RestClient client, Map<String, Object> body) {
        client.post()
                .uri("/api/v1/internal/events")
                .header("X-Internal-Token", internalToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .toBodilessEntity();
    }

    public boolean isEligibleForUserRoute(OutboxEventRecord event) {
        if (userRouteCutoff == null) {
            return false;
        }
        if (event == null || event.createdAt() == null) {
            return false;
        }
        return !event.createdAt().isBefore(userRouteCutoff);
    }

    private void postToUserEvents(RestClient client, Map<String, Object> body) {
        String responseBody;
        try {
            responseBody = client.post()
                    .uri("/api/v1/internal/events")
                    .header("X-Internal-Token", internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to call User service internal events endpoint: " + e.getMessage(), e);
        }

        if (responseBody == null || responseBody.isBlank()) {
            throw new IllegalStateException("User service returned empty response for event: " + body.get("eventType"));
        }

        com.fasterxml.jackson.databind.JsonNode root;
        try {
            root = objectMapper.readTree(responseBody);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("User service returned malformed JSON response: " + responseBody, e);
        }

        com.fasterxml.jackson.databind.JsonNode dataNode = (root != null && root.has("data") && root.get("data").isObject())
                ? root.get("data")
                : root;

        if (dataNode == null || !dataNode.has("handled")) {
            throw new IllegalStateException("User service response missing required 'handled' field: " + responseBody);
        }

        if (!dataNode.get("handled").asBoolean(false)) {
            throw new IllegalStateException("User service reported handled=false for event: " + body.get("eventType"));
        }

        log.debug("User service acknowledged event [{}], handled=true, applied={}",
                body.get("eventId"),
                dataNode.has("applied") ? dataNode.get("applied").asBoolean() : "n/a");
    }

    private OutboxEventRecord mapRow(ResultSet rs, int rowNum) throws SQLException {
        java.sql.Timestamp createdAtTs = rs.getTimestamp("created_at");
        return new OutboxEventRecord(
                rs.getObject("id", UUID.class),
                rs.getString("event_type"),
                rs.getString("payload"),
                rs.getString("trace_id"),
                rs.getInt("retry_count"),
                createdAtTs != null ? createdAtTs.toInstant() : Instant.now()
        );
    }

    public record OutboxEventRecord(
            UUID id,
            String eventType,
            String payload,
            String traceId,
            int retryCount,
            Instant createdAt
    ) {
        public OutboxEventRecord(UUID id, String eventType, String payload, String traceId, int retryCount) {
            this(id, eventType, payload, traceId, retryCount, Instant.now());
        }
    }

    public boolean isUserRouteEnabled() {
        return userRouteEnabled;
    }

    public Instant getUserRouteCutoff() {
        return userRouteCutoff;
    }
}
