package com.nexus.catalog.infrastructure.event;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.infrastructure.persistence.AbstractPostgresIntegrationTest;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class CatalogOutboxRelayPostgresIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private ObjectMapper objectMapper;
    private RestClient fulfillmentRestClient;
    private RestClient notificationRestClient;
    private MockRestServiceServer fulfillmentServer;
    private MockRestServiceServer notificationServer;
    private CatalogOutboxRelayWorker worker;

    private static final String FULFILLMENT_BASE_URL = "http://fulfillment-service";
    private static final String NOTIFICATION_BASE_URL = "http://notification-service";
    private static final String INTERNAL_EVENTS_PATH = "/api/v1/internal/events";
    private static final String TOKEN = "test-token";

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();

        RestClient.Builder fulfillmentBuilder = RestClient.builder().baseUrl(FULFILLMENT_BASE_URL);
        fulfillmentServer = MockRestServiceServer.bindTo(fulfillmentBuilder).build();
        fulfillmentRestClient = fulfillmentBuilder.build();

        RestClient.Builder notificationBuilder = RestClient.builder().baseUrl(NOTIFICATION_BASE_URL);
        notificationServer = MockRestServiceServer.bindTo(notificationBuilder).build();
        notificationRestClient = notificationBuilder.build();

        worker = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                fulfillmentRestClient,
                notificationRestClient,
                TOKEN,
                true,
                50,
                true,   // variantCreatedRouteEnabled
                true,   // variantUpdatedRouteEnabled
                true,   // notificationRouteEnabled
                Instant.EPOCH // cutoff
        );

        cleanupOutbox();
    }

    @AfterEach
    void tearDown() {
        cleanupOutbox();
    }

    private void cleanupOutbox() {
        jdbcTemplate.update("DELETE FROM catalog_svc.outbox_event");
    }

    private void insertOutboxEvent(UUID id, String eventType, String aggregateType, UUID aggregateId,
                                  String payload, String traceId, int retryCount,
                                  String lastError, Timestamp createdAt, Timestamp publishedAt) {
        jdbcTemplate.update(
                "INSERT INTO catalog_svc.outbox_event (id, event_type, aggregate_type, aggregate_id, payload, trace_id, retry_count, last_error, created_at, published_at) "
                        + "VALUES (?, ?, ?, ?, ?::jsonb, ?, ?, ?, ?, ?)",
                id, eventType, aggregateType, aggregateId, payload, traceId, retryCount, lastError, createdAt, publishedAt
        );
    }

    @Test
    @DisplayName("IT-01: Postgres relay picks up multiple event types with stable eventId and updates published_at")
    void relayPendingEvents_successMultiRouting_updatesPostgresState() {
        UUID id1 = UUID.randomUUID();
        UUID id2 = UUID.randomUUID();
        UUID id3 = UUID.randomUUID();

        // 1. Variant created -> Fulfillment
        insertOutboxEvent(id1, "catalog.product_variant_created.v1", "VARIANT", UUID.randomUUID(),
                "{\"productId\":\"" + UUID.randomUUID() + "\",\"variantId\":\"" + id1 + "\",\"sku\":\"SKU-001\",\"stockQuantity\":10}",
                "trace-it-1", 0, null, Timestamp.from(Instant.now().minusSeconds(10)), null);

        // 2. Product created -> Notification
        insertOutboxEvent(id2, "catalog.product_created.v1", "PRODUCT", UUID.randomUUID(),
                "{\"productId\":\"" + UUID.randomUUID() + "\",\"title\":\"Laptop\",\"sellerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-it-2", 0, null, Timestamp.from(Instant.now().minusSeconds(5)), null);

        // 3. Category mapping requested -> Notification
        insertOutboxEvent(id3, "catalog.category_mapping_requested.v1", "CATEGORY_MAPPING", UUID.randomUUID(),
                "{\"storeCategoryId\":\"" + UUID.randomUUID() + "\",\"storeCategoryName\":\"Store Cat\",\"sellerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-it-3", 0, null, Timestamp.from(Instant.now().minusSeconds(2)), null);

        fulfillmentServer.expect(requestTo(FULFILLMENT_BASE_URL + INTERNAL_EVENTS_PATH))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andExpect(jsonPath("$.eventId").value(id1.toString()))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        notificationServer.expect(requestTo(NOTIFICATION_BASE_URL + INTERNAL_EVENTS_PATH))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andExpect(jsonPath("$.eventId").value(id2.toString()))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        notificationServer.expect(requestTo(NOTIFICATION_BASE_URL + INTERNAL_EVENTS_PATH))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andExpect(jsonPath("$.eventId").value(id3.toString()))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relayPendingEvents();

        fulfillmentServer.verify();
        notificationServer.verify();

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, event_type, retry_count, published_at, last_error FROM catalog_svc.outbox_event ORDER BY created_at ASC"
        );

        assertThat(rows).hasSize(3);

        for (Map<String, Object> row : rows) {
            assertThat(row.get("published_at")).isNotNull();
            assertThat(row.get("retry_count")).isEqualTo(0);
            assertThat(row.get("last_error")).isNull();
        }
    }

    @Test
    @DisplayName("IT-02: Unsupported event type in Postgres is quarantined with [UNSUPPORTED_EVENT_TYPE] without dispatch")
    void relayPendingEvents_unsupportedEventType_quarantinedDirectly() {
        UUID unsupportedId = UUID.randomUUID();

        insertOutboxEvent(unsupportedId, "catalog.unsupported_event.v1", "UNKNOWN", UUID.randomUUID(),
                "{\"foo\":\"bar\"}", "trace-unsupported", 0, null,
                Timestamp.from(Instant.now()), null);

        worker.relayPendingEvents();

        // Zero network calls
        fulfillmentServer.verify();
        notificationServer.verify();

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT id, retry_count, published_at, last_error FROM catalog_svc.outbox_event WHERE id = ?",
                unsupportedId
        );

        assertThat(row.get("published_at")).isNull();
        assertThat(row.get("retry_count")).isEqualTo(CatalogOutboxRelayWorker.MAX_RETRIES);
        assertThat((String) row.get("last_error")).startsWith(CatalogOutboxRelayWorker.TAG_UNSUPPORTED);
    }

    @Test
    @DisplayName("IT-03: Permanent client error (HTTP 400) is quarantined with [PERMANENT_CLIENT_ERROR]")
    void relayPendingEvents_permanentClientError_quarantinedImmediately() {
        UUID id = UUID.randomUUID();

        insertOutboxEvent(id, "catalog.product_created.v1", "PRODUCT", UUID.randomUUID(),
                "{\"productId\":\"" + UUID.randomUUID() + "\",\"title\":\"Book\",\"sellerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-fail-400", 0, null, Timestamp.from(Instant.now()), null);

        notificationServer.expect(requestTo(NOTIFICATION_BASE_URL + INTERNAL_EVENTS_PATH))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withBadRequest());

        worker.relayPendingEvents();

        notificationServer.verify();

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT id, retry_count, published_at, last_error FROM catalog_svc.outbox_event WHERE id = ?",
                id
        );

        assertThat(row.get("published_at")).isNull();
        assertThat(row.get("retry_count")).isEqualTo(CatalogOutboxRelayWorker.MAX_RETRIES);
        assertThat((String) row.get("last_error")).startsWith(CatalogOutboxRelayWorker.TAG_PERMANENT_CLIENT);
    }

    @Test
    @DisplayName("IT-04: Transient failure (HTTP 500) increments retry_count and stores [TRANSIENT_RETRY] in Postgres")
    void relayPendingEvents_transientFailure_incrementsRetryAndRecordsError() {
        UUID id = UUID.randomUUID();

        insertOutboxEvent(id, "catalog.product_created.v1", "PRODUCT", UUID.randomUUID(),
                "{\"productId\":\"" + UUID.randomUUID() + "\",\"title\":\"Book\",\"sellerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-fail-1", 0, null, Timestamp.from(Instant.now()), null);

        notificationServer.expect(requestTo(NOTIFICATION_BASE_URL + INTERNAL_EVENTS_PATH))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        worker.relayPendingEvents();

        notificationServer.verify();

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT id, retry_count, published_at, last_error FROM catalog_svc.outbox_event WHERE id = ?",
                id
        );

        assertThat(row.get("published_at")).isNull();
        assertThat(row.get("retry_count")).isEqualTo(1);
        assertThat((String) row.get("last_error")).startsWith(CatalogOutboxRelayWorker.TAG_TRANSIENT_RETRY);
    }

    @Test
    @DisplayName("IT-05: Reaching 10th failure flags [DELIVERY_RETRY_EXHAUSTED] terminal marker in Postgres")
    void relayPendingEvents_tenthFailure_flagsDeliveryRetryExhausted() {
        UUID id = UUID.randomUUID();

        insertOutboxEvent(id, "catalog.product_variant_created.v1", "VARIANT", UUID.randomUUID(),
                "{\"productId\":\"" + UUID.randomUUID() + "\",\"variantId\":\"" + id + "\",\"sku\":\"SKU-999\",\"stockQuantity\":5}",
                "trace-fail-10", 9, "Attempt 9 failed", Timestamp.from(Instant.now()), null);

        fulfillmentServer.expect(requestTo(FULFILLMENT_BASE_URL + INTERNAL_EVENTS_PATH))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        worker.relayPendingEvents();

        fulfillmentServer.verify();

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT id, retry_count, published_at, last_error FROM catalog_svc.outbox_event WHERE id = ?",
                id
        );

        assertThat(row.get("published_at")).isNull();
        assertThat(row.get("retry_count")).isEqualTo(CatalogOutboxRelayWorker.MAX_RETRIES);
        assertThat((String) row.get("last_error")).startsWith(CatalogOutboxRelayWorker.TAG_DELIVERY_EXHAUSTED);
    }

    @Test
    @DisplayName("IT-06: Rollout cutoff gate excludes legacy events from being polled and protects them from mutation")
    void relayPendingEvents_rolloutCutoff_protectsHistoricalBacklog() {
        Instant cutoff = Instant.now().minusSeconds(60);
        CatalogOutboxRelayWorker gatedWorker = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                fulfillmentRestClient,
                notificationRestClient,
                TOKEN,
                true,
                50,
                true,
                true,
                true,
                cutoff
        );

        UUID legacyEventId = UUID.randomUUID();
        UUID newEventId = UUID.randomUUID();

        // 1. Legacy notification event created 2 hours before cutoff
        insertOutboxEvent(legacyEventId, "catalog.product_created.v1", "PRODUCT", UUID.randomUUID(),
                "{\"productId\":\"" + UUID.randomUUID() + "\",\"title\":\"Old Product\",\"sellerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-legacy", 0, null, Timestamp.from(cutoff.minusSeconds(7200)), null);

        // 2. New notification event created 10 seconds after cutoff
        insertOutboxEvent(newEventId, "catalog.product_created.v1", "PRODUCT", UUID.randomUUID(),
                "{\"productId\":\"" + UUID.randomUUID() + "\",\"title\":\"New Product\",\"sellerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-new", 0, null, Timestamp.from(cutoff.plusSeconds(10)), null);

        notificationServer.expect(requestTo(NOTIFICATION_BASE_URL + INTERNAL_EVENTS_PATH))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.eventId").value(newEventId.toString()))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        gatedWorker.relayPendingEvents();

        notificationServer.verify();

        // Check legacy event in DB: untouched, retry_count = 0, published_at = null
        Map<String, Object> legacyRow = jdbcTemplate.queryForMap(
                "SELECT retry_count, published_at, last_error FROM catalog_svc.outbox_event WHERE id = ?",
                legacyEventId
        );
        assertThat(legacyRow.get("published_at")).isNull();
        assertThat(legacyRow.get("retry_count")).isEqualTo(0);
        assertThat(legacyRow.get("last_error")).isNull();

        // Check new event in DB: successfully published
        Map<String, Object> newRow = jdbcTemplate.queryForMap(
                "SELECT retry_count, published_at, last_error FROM catalog_svc.outbox_event WHERE id = ?",
                newEventId
        );
        assertThat(newRow.get("published_at")).isNotNull();
        assertThat(newRow.get("retry_count")).isEqualTo(0);
    }

    @Test
    @DisplayName("IT-07: Variant updated route disabled excludes catalog.product_variant_updated.v1 from being polled")
    void relayPendingEvents_variantUpdatedDisabled_excludesEvents() {
        CatalogOutboxRelayWorker gatedWorker = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                fulfillmentRestClient,
                notificationRestClient,
                TOKEN,
                true,
                50,
                true,   // variantCreated = enabled
                false,  // variantUpdated = DISABLED
                true,   // notification = enabled
                Instant.EPOCH
        );

        UUID updatedEventId = UUID.randomUUID();
        UUID createdEventId = UUID.randomUUID();

        // 1. Variant updated event (disabled route)
        insertOutboxEvent(updatedEventId, "catalog.product_variant_updated.v1", "VARIANT", UUID.randomUUID(),
                "{\"productId\":\"" + UUID.randomUUID() + "\",\"variantId\":\"" + updatedEventId + "\",\"stockQuantity\":25}",
                "trace-it-updated", 0, null, Timestamp.from(Instant.now().minusSeconds(10)), null);

        // 2. Variant created event (enabled route)
        insertOutboxEvent(createdEventId, "catalog.product_variant_created.v1", "VARIANT", UUID.randomUUID(),
                "{\"productId\":\"" + UUID.randomUUID() + "\",\"variantId\":\"" + createdEventId + "\",\"stockQuantity\":10}",
                "trace-it-created", 0, null, Timestamp.from(Instant.now().minusSeconds(5)), null);

        fulfillmentServer.expect(requestTo(FULFILLMENT_BASE_URL + INTERNAL_EVENTS_PATH))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.eventId").value(createdEventId.toString()))
                .andExpect(jsonPath("$.eventType").value("catalog.product_variant_created.v1"))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        gatedWorker.relayPendingEvents();

        fulfillmentServer.verify();

        // Check variant_updated in DB: completely untouched (retry_count = 0, published_at = null, last_error = null)
        Map<String, Object> updatedRow = jdbcTemplate.queryForMap(
                "SELECT retry_count, published_at, last_error FROM catalog_svc.outbox_event WHERE id = ?",
                updatedEventId
        );
        assertThat(updatedRow.get("published_at")).isNull();
        assertThat(updatedRow.get("retry_count")).isEqualTo(0);
        assertThat(updatedRow.get("last_error")).isNull();

        // Check variant_created in DB: successfully published
        Map<String, Object> createdRow = jdbcTemplate.queryForMap(
                "SELECT retry_count, published_at, last_error FROM catalog_svc.outbox_event WHERE id = ?",
                createdEventId
        );
        assertThat(createdRow.get("published_at")).isNotNull();
        assertThat(createdRow.get("retry_count")).isEqualTo(0);
    }
}
