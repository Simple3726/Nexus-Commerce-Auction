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
    private MockRestServiceServer mockServer;
    private RestClient restClient;
    private CommerceOutboxRelayWorker worker;

    private static final String BASE_URL = "http://notification-service";
    private static final String TOKEN = "test-internal-token";

    @BeforeEach
    void setUp() {
        outboxEventRepository = new InMemoryOutboxEventRepository();

        RestClient.Builder restClientBuilder = RestClient.builder().baseUrl(BASE_URL);
        mockServer = MockRestServiceServer.bindTo(restClientBuilder).build();
        restClient = restClientBuilder.build();

        worker = new CommerceOutboxRelayWorker(
                outboxEventRepository,
                objectMapper,
                restClient,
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
                restClient,
                TOKEN,
                false
        );

        OutboxEvent event = createEvent("order.paid.v1");
        outboxEventRepository.save(event);

        disabledWorker.relayPendingEvents();

        mockServer.verify();
        OutboxEvent fromDb = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(fromDb.getPublishedAt()).isNull();
    }

    @Test
    @DisplayName("Should do nothing when no pending events exist")
    void relayPendingEvents_whenEmpty_doesNothing() {
        worker.relayPendingEvents();
        mockServer.verify();
    }

    @Test
    @DisplayName("Should relay event successfully and update publishedAt timestamp")
    void relaySingleEvent_whenSuccess_updatesPublishedAt() {
        OutboxEvent event = createEvent("order.paid.v1");
        outboxEventRepository.save(event);

        mockServer.expect(requestTo(BASE_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        worker.relaySingleEvent(event);

        mockServer.verify();
        OutboxEvent updated = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(updated.getPublishedAt()).isNotNull();
        assertThat(updated.getLastError()).isNull();
    }

    @Test
    @DisplayName("Should handle relay failure by incrementing retryCount and setting lastError")
    void relaySingleEvent_whenFailure_incrementsRetryCountAndLastError() {
        OutboxEvent event = createEvent("order.paid.v1");
        outboxEventRepository.save(event);

        mockServer.expect(requestTo(BASE_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        worker.relaySingleEvent(event);

        mockServer.verify();
        OutboxEvent updated = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(updated.getPublishedAt()).isNull();
        assertThat(updated.getRetryCount()).isEqualTo(1);
        assertThat(updated.getLastError()).isNotEmpty();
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
            return events.stream().filter(e -> e.getPublishedAt() == null).limit(limit).toList();
        }
    }
}

