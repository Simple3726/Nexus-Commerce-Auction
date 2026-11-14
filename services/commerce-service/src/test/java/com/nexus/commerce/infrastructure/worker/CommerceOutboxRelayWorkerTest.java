package com.nexus.commerce.infrastructure.worker;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class CommerceOutboxRelayWorkerTest {

    private InMemoryOutboxEventRepository outboxEventRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockRestServiceServer notificationMockServer;
    private MockRestServiceServer fulfillmentMockServer;
    private RestClient notificationRestClient;
    private RestClient fulfillmentRestClient;
    private CommerceOutboxRelayWorker worker;

    private static final String NOTIFICATION_URL = "http://notification-service";
    private static final String FULFILLMENT_URL = "http://fulfillment-service";
    private static final String TOKEN = "test-internal-token";

    @BeforeEach
    void setUp() {
        outboxEventRepository = new InMemoryOutboxEventRepository();

        RestClient.Builder notificationBuilder = RestClient.builder().baseUrl(NOTIFICATION_URL);
        notificationMockServer = MockRestServiceServer.bindTo(notificationBuilder).build();
        notificationRestClient = notificationBuilder.build();

        RestClient.Builder fulfillmentBuilder = RestClient.builder().baseUrl(FULFILLMENT_URL);
        fulfillmentMockServer = MockRestServiceServer.bindTo(fulfillmentBuilder).build();
        fulfillmentRestClient = fulfillmentBuilder.build();

        worker = new CommerceOutboxRelayWorker(
                outboxEventRepository,
                objectMapper,
                notificationRestClient,
                fulfillmentRestClient,
                TOKEN,
                true
        );
    }

    @Test
    @DisplayName("Should do nothing when relay is disabled")
    void relayPendingEvents_whenDisabled_doesNothing() {
        CommerceOutboxRelayWorker disabledWorker = new CommerceOutboxRelayWorker(
                outboxEventRepository,
                objectMapper,
                notificationRestClient,
                TOKEN,
                false
        );

        OutboxEvent event = createEvent("order.paid.v1");
        outboxEventRepository.save(event);

        disabledWorker.relayPendingEvents();

        notificationMockServer.verify();
        OutboxEvent fromDb = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(fromDb.getPublishedAt()).isNull();
    }

    @Test
    @DisplayName("Should do nothing when no pending events exist")
    void relayPendingEvents_whenEmpty_doesNothing() {
        worker.relayPendingEvents();
        notificationMockServer.verify();
    }

    @Test
    @DisplayName("Should relay event successfully and update publishedAt timestamp")
    void relaySingleEvent_whenSuccess_updatesPublishedAt() {
        OutboxEvent event = createEvent("order.paid.v1");
        outboxEventRepository.save(event);

        notificationMockServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        fulfillmentMockServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(event);

        notificationMockServer.verify();
        fulfillmentMockServer.verify();
        OutboxEvent updated = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(updated.getPublishedAt()).isNotNull();
        assertThat(updated.getLastError()).isNull();
    }

    @Test
    @DisplayName("Should relay order.cancelled.v1 to both notification-service and fulfillment-service")
    void relaySingleEvent_whenOrderCancelled_relaysToBothServices() {
        OutboxEvent event = createEvent("order.cancelled.v1");
        outboxEventRepository.save(event);

        notificationMockServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        fulfillmentMockServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(event);

        notificationMockServer.verify();
        fulfillmentMockServer.verify();
        OutboxEvent updated = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(updated.getPublishedAt()).isNotNull();
    }

    @Test
    @DisplayName("Should relay order.paid.v1 with auctionId to both notification-service and auction-service")
    void relaySingleEvent_whenAuctionOrderPaid_relaysToNotificationAndAuctionService() {
        RestClient.Builder auctionBuilder = RestClient.builder().baseUrl("http://auction-service");
        MockRestServiceServer auctionMockServer = MockRestServiceServer.bindTo(auctionBuilder).build();

        CommerceOutboxRelayWorker auctionAwareWorker = new CommerceOutboxRelayWorker(
                outboxEventRepository,
                objectMapper,
                notificationRestClient,
                fulfillmentRestClient,
                auctionBuilder.build(),
                TOKEN,
                true
        );

        OutboxEvent event = OutboxEvent.builder()
                .id(UUID.randomUUID())
                .eventType("order.paid.v1")
                .aggregateType("ORDER")
                .aggregateId(UUID.randomUUID())
                .payload("{\"orderId\":\"" + UUID.randomUUID() + "\",\"auctionId\":\"" + UUID.randomUUID() + "\",\"source\":\"AUCTION\"}")
                .traceId("trace-auction-paid")
                .retryCount(0)
                .createdAt(Instant.now())
                .build();
        outboxEventRepository.save(event);

        notificationMockServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        fulfillmentMockServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        auctionMockServer.expect(requestTo("http://auction-service/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"PROCESSED\"}", MediaType.APPLICATION_JSON));

        auctionAwareWorker.relaySingleEvent(event);

        notificationMockServer.verify();
        fulfillmentMockServer.verify();
        auctionMockServer.verify();
        OutboxEvent updated = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(updated.getPublishedAt()).isNotNull();
    }

    @Test
    @DisplayName("Should apply Exponential Backoff on failure and skip immediate subsequent poll")
    void relaySingleEvent_whenFailure_incrementsRetryCountAndAppliesExponentialBackoff() {
        OutboxEvent event = createEvent("order.paid.v1");
        outboxEventRepository.save(event);

        notificationMockServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        // First poll triggers HTTP call and fails -> sets backoff timer (4s)
        worker.relayPendingEvents();
        notificationMockServer.verify();

        OutboxEvent updated = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(updated.getPublishedAt()).isNull();
        assertThat(updated.getRetryCount()).isEqualTo(1);
        assertThat(updated.getLastError()).isNotEmpty();
        assertThat(worker.isReadyForRetry(updated, Instant.now())).isFalse();

        // Immediate second poll within backoff window should NOT make another HTTP request
        notificationMockServer.reset();
        worker.relayPendingEvents();
        notificationMockServer.verify();
        assertThat(outboxEventRepository.findById(event.getId()).orElseThrow().getRetryCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("Should transition event to Dead Letter Queue (DLQ) when max retries (10) are exhausted")
    void relaySingleEvent_whenMaxRetriesExhausted_marksDlq() {
        OutboxEvent event = createEvent("order.paid.v1");
        event.setRetryCount(CommerceOutboxRelayWorker.MAX_RETRIES - 1); // 9
        outboxEventRepository.save(event);

        notificationMockServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        worker.relaySingleEvent(event);

        notificationMockServer.verify();
        OutboxEvent dlqEvent = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(dlqEvent.getRetryCount()).isEqualTo(CommerceOutboxRelayWorker.MAX_RETRIES);
        assertThat(dlqEvent.getLastError()).startsWith(CommerceOutboxRelayWorker.DLQ_PREFIX);
        assertThat(worker.isReadyForRetry(dlqEvent, Instant.now().plusSeconds(3600))).isFalse();
    }

    private OutboxEvent createEvent(String eventType) {
        return OutboxEvent.builder()
                .id(UUID.randomUUID())
                .eventType(eventType)
                .aggregateType("ORDER")
                .aggregateId(UUID.randomUUID())
                .payload("{\"orderId\":\"" + UUID.randomUUID() + "\",\"totalAmount\":500000}")
                .traceId("trace-123")
                .retryCount(0)
                .createdAt(Instant.now())
                .build();
    }

    private static class InMemoryOutboxEventRepository implements OutboxEventRepository {
        private final List<OutboxEvent> events = new ArrayList<>();

        @Override
        public OutboxEvent save(OutboxEvent outboxEvent) {
            events.removeIf(e -> e.getId().equals(outboxEvent.getId()));
            events.add(outboxEvent);
            return outboxEvent;
        }

        @Override
        public Optional<OutboxEvent> findById(UUID id) {
            return events.stream().filter(e -> id.equals(e.getId())).findFirst();
        }

        @Override
        public List<OutboxEvent> findPendingEvents(int limit) {
            return events.stream()
                    .filter(e -> e.getPublishedAt() == null && e.getRetryCount() < CommerceOutboxRelayWorker.MAX_RETRIES)
                    .limit(limit)
                    .toList();
        }
    }
}
