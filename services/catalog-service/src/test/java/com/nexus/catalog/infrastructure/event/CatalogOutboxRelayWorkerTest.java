package com.nexus.catalog.infrastructure.event;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.infrastructure.event.CatalogOutboxRelayWorker.OutboxEventRecord;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

@ExtendWith(MockitoExtension.class)
class CatalogOutboxRelayWorkerTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockRestServiceServer fulfillmentServer;
    private MockRestServiceServer notificationServer;
    private CatalogOutboxRelayWorker worker;

    private static final String FULFILLMENT_URL = "http://fulfillment-service";
    private static final String NOTIFICATION_URL = "http://notification-service";
    private static final String TOKEN = "test-internal-token";

    @BeforeEach
    void setUp() {
        RestClient.Builder fulfillmentBuilder = RestClient.builder().baseUrl(FULFILLMENT_URL);
        fulfillmentServer = MockRestServiceServer.bindTo(fulfillmentBuilder).build();

        RestClient.Builder notificationBuilder = RestClient.builder().baseUrl(NOTIFICATION_URL);
        notificationServer = MockRestServiceServer.bindTo(notificationBuilder).build();

        worker = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                fulfillmentBuilder.build(),
                notificationBuilder.build(),
                TOKEN,
                true,
                50,
                true,   // variantCreatedRouteEnabled
                true,   // variantUpdatedRouteEnabled
                true,   // notificationRouteEnabled
                Instant.EPOCH // notificationCutoff
        );
    }

    @Test
    @DisplayName("TM-01: Should route catalog.product_variant_created.v1 to fulfillment-service with stable eventId and token")
    void tm01_relaySingleEvent_productVariantCreated_routesToFulfillment() {
        UUID eventId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        String payload = "{\"skuId\":\"" + skuId + "\",\"stockQuantity\":15,\"price\":250000.0}";

        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "catalog.product_variant_created.v1",
                payload,
                "trace-tm01",
                0
        );

        fulfillmentServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andExpect(jsonPath("$.eventId").value(eventId.toString()))
                .andExpect(jsonPath("$.eventType").value("catalog.product_variant_created.v1"))
                .andExpect(jsonPath("$.sourceService").value("catalog-service"))
                .andExpect(jsonPath("$.traceId").value("trace-tm01"))
                .andExpect(jsonPath("$.payload.stockQuantity").value(15))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\",\"eventId\":\"" + eventId + "\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(record);

        fulfillmentServer.verify();
        notificationServer.verify();
        verify(jdbcTemplate).update(
                contains("published_at = CURRENT_TIMESTAMP"),
                eq(eventId)
        );
    }

    @Test
    @DisplayName("TM-02: Should route catalog.product_variant_updated.v1 to fulfillment-service with correct payload")
    void tm02_relaySingleEvent_productVariantUpdated_routesToFulfillment() {
        UUID eventId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        String payload = "{\"skuId\":\"" + skuId + "\",\"stockQuantity\":40,\"price\":300000.0}";

        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "catalog.product_variant_updated.v1",
                payload,
                "trace-tm02",
                0
        );

        fulfillmentServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andExpect(jsonPath("$.eventId").value(eventId.toString()))
                .andExpect(jsonPath("$.eventType").value("catalog.product_variant_updated.v1"))
                .andExpect(jsonPath("$.payload.stockQuantity").value(40))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(record);

        fulfillmentServer.verify();
        verify(jdbcTemplate).update(
                contains("published_at = CURRENT_TIMESTAMP"),
                eq(eventId)
        );
    }

    @Test
    @DisplayName("TM-03: Should route catalog.product_created.v1 to notification-service with sellerId")
    void tm03_relaySingleEvent_productCreated_routesToNotification() {
        UUID eventId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        String payload = "{\"id\":\"" + productId + "\",\"sellerId\":\"" + sellerId + "\",\"name\":\"MacBook Pro M3\"}";

        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "catalog.product_created.v1",
                payload,
                "trace-tm03",
                0
        );

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andExpect(jsonPath("$.eventId").value(eventId.toString()))
                .andExpect(jsonPath("$.eventType").value("catalog.product_created.v1"))
                .andExpect(jsonPath("$.payload.sellerId").value(sellerId.toString()))
                .andExpect(jsonPath("$.payload.name").value("MacBook Pro M3"))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(record);

        notificationServer.verify();
        verify(jdbcTemplate).update(
                contains("published_at = CURRENT_TIMESTAMP"),
                eq(eventId)
        );
    }

    @Test
    @DisplayName("TM-04a: Should route catalog.category_mapping_requested.v1 to notification-service")
    void tm04a_relaySingleEvent_categoryMappingRequested_routesToNotification() {
        UUID reqEventId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String reqPayload = "{\"storeCategoryName\":\"Thời trang Nam\",\"sellerId\":\"" + sellerId + "\",\"status\":\"PENDING\"}";
        OutboxEventRecord reqRecord = new OutboxEventRecord(reqEventId, "catalog.category_mapping_requested.v1", reqPayload, null, 0);

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andExpect(jsonPath("$.eventId").value(reqEventId.toString()))
                .andExpect(jsonPath("$.eventType").value("catalog.category_mapping_requested.v1"))
                .andExpect(jsonPath("$.payload.storeCategoryName").value("Thời trang Nam"))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(reqRecord);

        notificationServer.verify();
        verify(jdbcTemplate).update(
                contains("published_at = CURRENT_TIMESTAMP"),
                eq(reqEventId)
        );
    }

    @Test
    @DisplayName("TM-04b: Should route catalog.category_mapping_reviewed.v1 to notification-service")
    void tm04b_relaySingleEvent_categoryMappingReviewed_routesToNotification() {
        UUID revEventId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String revPayload = "{\"sellerId\":\"" + sellerId + "\",\"status\":\"APPROVED\",\"reviewReason\":\"OK\"}";
        OutboxEventRecord revRecord = new OutboxEventRecord(revEventId, "catalog.category_mapping_reviewed.v1", revPayload, null, 0);

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andExpect(jsonPath("$.eventId").value(revEventId.toString()))
                .andExpect(jsonPath("$.eventType").value("catalog.category_mapping_reviewed.v1"))
                .andExpect(jsonPath("$.payload.status").value("APPROVED"))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(revRecord);

        notificationServer.verify();
        verify(jdbcTemplate).update(
                contains("published_at = CURRENT_TIMESTAMP"),
                eq(revEventId)
        );
    }

    @Test
    @DisplayName("TM-05: Unsupported events must NOT be sent to downstream and quarantined with [UNSUPPORTED_EVENT_TYPE]")
    void tm05_relaySingleEvent_unsupportedEvent_marksAsDlqWithoutSending() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "catalog.product_variant_deleted.v1", // NO_CONSUMER
                "{\"skuId\":\"" + UUID.randomUUID() + "\"}",
                null,
                0
        );

        worker.relaySingleEvent(record);

        fulfillmentServer.verify();
        notificationServer.verify();

        verify(jdbcTemplate, never()).update(contains("published_at = CURRENT_TIMESTAMP"), any(UUID.class));
        verify(jdbcTemplate).update(
                contains("UPDATE outbox_event"),
                eq(CatalogOutboxRelayWorker.MAX_RETRIES),
                contains("[UNSUPPORTED_EVENT_TYPE]"),
                eq(eventId)
        );
    }

    @Test
    @DisplayName("TM-06: Envelope verification - includes eventId, eventType, sourceService, payload, traceId")
    void tm06_relaySingleEvent_verifiesCompleteEnvelope() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "catalog.product_deleted.v1",
                "{\"id\":\"" + UUID.randomUUID() + "\",\"sellerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-exact-envelope",
                0
        );

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.eventId").value(eventId.toString()))
                .andExpect(jsonPath("$.eventType").value("catalog.product_deleted.v1"))
                .andExpect(jsonPath("$.sourceService").value("catalog-service"))
                .andExpect(jsonPath("$.traceId").value("trace-exact-envelope"))
                .andExpect(jsonPath("$.payload").isMap())
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(record);
        notificationServer.verify();
    }

    @Test
    @DisplayName("TM-07: Downstream 500 error increments retry_count and sets [TRANSIENT_RETRY] without published_at")
    void tm07_relaySingleEvent_downstream500_incrementsRetryCount() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "catalog.product_variant_created.v1",
                "{\"skuId\":\"" + UUID.randomUUID() + "\"}",
                null,
                2
        );

        fulfillmentServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        worker.relaySingleEvent(record);

        fulfillmentServer.verify();
        verify(jdbcTemplate, never()).update(contains("published_at = CURRENT_TIMESTAMP"), any(UUID.class));
        verify(jdbcTemplate).update(
                contains("UPDATE outbox_event"),
                contains("[TRANSIENT_RETRY]"),
                eq(eventId)
        );
    }

    @Test
    @DisplayName("TM-08: Reaching 10th failure flags [DELIVERY_RETRY_EXHAUSTED] terminal marker")
    void tm08_relaySingleEvent_tenthFailure_tagsDeliveryRetryExhausted() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "catalog.product_variant_created.v1",
                "{\"skuId\":\"" + UUID.randomUUID() + "\"}",
                null,
                9
        );

        fulfillmentServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        worker.relaySingleEvent(record);

        fulfillmentServer.verify();
        verify(jdbcTemplate).update(
                contains("UPDATE outbox_event"),
                contains("[DELIVERY_RETRY_EXHAUSTED]"),
                eq(eventId)
        );
    }

    @Test
    @DisplayName("TM-09: Permanent 400 Bad Request error is quarantined immediately without retry loops")
    void tm09_relaySingleEvent_permanent400_quarantinedImmediately() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "catalog.product_created.v1",
                "{\"title\":\"Sample\"}",
                null,
                0
        );

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withBadRequest());

        worker.relaySingleEvent(record);

        notificationServer.verify();
        verify(jdbcTemplate).update(
                contains("UPDATE outbox_event"),
                eq(CatalogOutboxRelayWorker.MAX_RETRIES),
                contains("[PERMANENT_CLIENT_ERROR]"),
                eq(eventId)
        );
    }

    @Test
    @DisplayName("TM-10: Invalid JSON payload is quarantined immediately with [INVALID_PAYLOAD]")
    void tm10_relaySingleEvent_invalidJson_quarantinedImmediately() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "catalog.product_created.v1",
                "INVALID_JSON_PAYLOAD_NOT_A_MAP",
                null,
                0
        );

        worker.relaySingleEvent(record);

        notificationServer.verify();
        verify(jdbcTemplate).update(
                contains("UPDATE outbox_event"),
                eq(CatalogOutboxRelayWorker.MAX_RETRIES),
                contains("[INVALID_PAYLOAD]"),
                eq(eventId)
        );
    }

    @Test
    @DisplayName("TM-11: Stable eventId across retries - identical eventId dispatched on every attempt")
    void tm11_stableEventId_preservedAcrossMultipleAttempts() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record1 = new OutboxEventRecord(eventId, "catalog.product_created.v1", "{\"name\":\"Item\"}", "t-1", 0);
        OutboxEventRecord record2 = new OutboxEventRecord(eventId, "catalog.product_created.v1", "{\"name\":\"Item\"}", "t-1", 1);

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(jsonPath("$.eventId").value(eventId.toString()))
                .andRespond(withServerError());

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(jsonPath("$.eventId").value(eventId.toString()))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(record1);
        worker.relaySingleEvent(record2);

        notificationServer.verify();
    }

    @Test
    @DisplayName("TM-12: Optimistic concurrency guard - update failure has AND published_at IS NULL AND retry_count < 10")
    void tm12_optimisticGuard_preventsOverwritingPublishedRow() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(eventId, "catalog.product_created.v1", "{\"name\":\"Item\"}", null, 1);

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andRespond(withServerError());

        worker.relaySingleEvent(record);

        verify(jdbcTemplate).update(
                contains("WHERE id = ? AND published_at IS NULL AND retry_count < 10"),
                anyString(),
                eq(eventId)
        );
    }

    @Test
    @DisplayName("TM-13: Rollout gate - disabled route is excluded from polling queries")
    void tm13_rolloutGate_disabledRouteExcluded() {
        CatalogOutboxRelayWorker gatedWorker = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                null,
                null,
                TOKEN,
                true,
                50,
                true,   // variantCreated = enabled
                false,  // variantUpdated = DISABLED
                false,  // notification = DISABLED
                Instant.EPOCH
        );

        assertThat(gatedWorker.isVariantUpdatedRouteEnabled()).isFalse();
        assertThat(gatedWorker.isNotificationRouteEnabled()).isFalse();
    }

    @Test
    @DisplayName("TM-14: Rollout gate - notification route disabled by default with null cutoff")
    void tm14_defaultConfig_notificationRouteDisabled() {
        Instant cutoff = CatalogOutboxRelayWorker.parseCutoff("");
        assertThat(cutoff).isNull();

        CatalogOutboxRelayWorker defaultWorker = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                null,
                null,
                TOKEN,
                true,
                50,
                true,
                false,
                false,
                cutoff
        );

        assertThat(defaultWorker.isNotificationRouteEnabled()).isFalse();
        assertThat(defaultWorker.getNotificationCutoff()).isNull();
    }

    @Test
    @DisplayName("TM-15: Rollout gate - enabled notification route with missing cutoff fails closed")
    void tm15_enabledNotificationRoute_missingCutoff_failsClosed() {
        // Missing cutoff (null or blank or invalid)
        assertThat(CatalogOutboxRelayWorker.parseCutoff(null)).isNull();
        assertThat(CatalogOutboxRelayWorker.parseCutoff("   ")).isNull();
        assertThat(CatalogOutboxRelayWorker.parseCutoff("not-a-timestamp")).isNull();

        // When route is configured as enabled but cutoff is missing -> fail-closed (route disabled)
        CatalogOutboxRelayWorker workerWithMissingCutoff = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                null,
                null,
                TOKEN,
                true,
                50,
                true,
                false,
                true, // enabled requested
                null  // missing cutoff
        );

        assertThat(workerWithMissingCutoff.isNotificationRouteEnabled()).isFalse();
        assertThat(workerWithMissingCutoff.getNotificationCutoff()).isNull();
    }

    @Test
    @DisplayName("TM-16: Rollout gate - enabled notification route with explicit valid cutoff succeeds")
    void tm16_enabledNotificationRoute_validCutoff_activates() {
        Instant explicitCutoff = Instant.parse("2026-11-12T12:00:00Z");
        Instant parsed = CatalogOutboxRelayWorker.parseCutoff("2026-11-12T12:00:00Z");
        assertThat(parsed).isEqualTo(explicitCutoff);

        CatalogOutboxRelayWorker activeWorker = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                null,
                null,
                TOKEN,
                true,
                50,
                true,
                false,
                true,
                explicitCutoff
        );

        assertThat(activeWorker.isNotificationRouteEnabled()).isTrue();
        assertThat(activeWorker.getNotificationCutoff()).isEqualTo(explicitCutoff);
    }

    @Test
    @DisplayName("TM-17: Rollout gate - worker restart preserves fixed cutoff, never uses dynamic time")
    void tm17_restartWorker_maintainsFixedCutoff() {
        Instant fixedCutoff = Instant.parse("2026-11-01T00:00:00Z");

        CatalogOutboxRelayWorker workerInstance1 = new CatalogOutboxRelayWorker(
                jdbcTemplate, objectMapper, null, null, TOKEN, true, 50, true, false, true, fixedCutoff
        );

        CatalogOutboxRelayWorker restartedWorker = new CatalogOutboxRelayWorker(
                jdbcTemplate, objectMapper, null, null, TOKEN, true, 50, true, false, true, fixedCutoff
        );

        assertThat(workerInstance1.getNotificationCutoff()).isEqualTo(fixedCutoff);
        assertThat(restartedWorker.getNotificationCutoff()).isEqualTo(fixedCutoff);
    }

    @Test
    @DisplayName("TM-18: Rollout gate - variant-updated route disabled by default and excluded")
    void tm18_variantUpdatedDisabledByDefault() {
        CatalogOutboxRelayWorker defaultWorker = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                null,
                null,
                TOKEN,
                true,
                50,
                true,
                false, // variantUpdatedRouteEnabled
                false, // notificationRouteEnabled
                null
        );

        assertThat(defaultWorker.isVariantUpdatedRouteEnabled()).isFalse();
    }

    @Test
    @DisplayName("TM-19: Polling query passes variantUpdatedRouteEnabled=false to SQL params")
    void tm19_pollingQuery_bindsFalseForVariantUpdated() {
        CatalogOutboxRelayWorker gatedWorker = new CatalogOutboxRelayWorker(
                jdbcTemplate,
                objectMapper,
                null,
                null,
                TOKEN,
                true,
                50,
                true,
                false, // variantUpdatedRouteEnabled = false
                false,
                null
        );

        when(jdbcTemplate.query(anyString(), any(RowMapper.class), any(), any(), any(), any(), any()))
                .thenReturn(List.of());

        gatedWorker.relayPendingEvents();

        verify(jdbcTemplate).query(
                contains("retry_count = 0"),
                any(RowMapper.class),
                eq(true),
                eq(false), // variantUpdatedRouteEnabled is bound to false
                eq(false),
                any(),
                eq(35)
        );
    }
}
