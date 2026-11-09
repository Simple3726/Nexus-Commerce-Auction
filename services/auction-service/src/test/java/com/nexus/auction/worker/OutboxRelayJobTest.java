package com.nexus.auction.worker;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.worker.OutboxRelayJob.OutboxEventRecord;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

@ExtendWith(MockitoExtension.class)
class OutboxRelayJobTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockRestServiceServer notificationServer;
    private MockRestServiceServer commerceServer;
    private MockRestServiceServer fulfillmentServer;
    private OutboxRelayJob job;

    private static final String NOTIFICATION_URL = "http://notification-service";
    private static final String COMMERCE_URL = "http://commerce-service";
    private static final String FULFILLMENT_URL = "http://fulfillment-service";
    private static final String TOKEN = "test-internal-token";

    @BeforeEach
    void setUp() {
        RestClient.Builder notifBuilder = RestClient.builder().baseUrl(NOTIFICATION_URL);
        notificationServer = MockRestServiceServer.bindTo(notifBuilder).build();

        RestClient.Builder commerceBuilder = RestClient.builder().baseUrl(COMMERCE_URL);
        commerceServer = MockRestServiceServer.bindTo(commerceBuilder).build();

        RestClient.Builder fulfillmentBuilder = RestClient.builder().baseUrl(FULFILLMENT_URL);
        fulfillmentServer = MockRestServiceServer.bindTo(fulfillmentBuilder).build();

        job = new OutboxRelayJob(
                jdbcTemplate,
                objectMapper,
                notifBuilder.build(),
                commerceBuilder.build(),
                fulfillmentBuilder.build(),
                TOKEN,
                true
        );
    }

    @Test
    @DisplayName("SRS 3.5.3.4: Should route auction.settled.v1 to both notification-service and commerce-service")
    void relaySingleEvent_whenAuctionSettled_routesToNotificationAndCommerce() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.settled.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"finalPrice\":500000}",
                "trace-1",
                0
        );

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        commerceServer.expect(requestTo(COMMERCE_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"PROCESSED\"}", MediaType.APPLICATION_JSON));

        job.relaySingleEvent(record);

        notificationServer.verify();
        commerceServer.verify();
        fulfillmentServer.verify();
        verify(jdbcTemplate).update(anyString(), eq(eventId));
    }

    @Test
    @DisplayName("BR-04 & SRS 3.6.1.16: Should route auction.completed.v1 to notification-service and commit reservation on fulfillment-service")
    void relaySingleEvent_whenAuctionCompleted_commitsInventoryReservation() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.completed.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"reservationId\":\"RES-REMOTE-99\"}",
                "trace-2",
                0
        );

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        fulfillmentServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        fulfillmentServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/inventory/reservations/RES-REMOTE-99/commit"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"status\":\"COMMITTED\"}", MediaType.APPLICATION_JSON));

        job.relaySingleEvent(record);

        notificationServer.verify();
        fulfillmentServer.verify();
        verify(jdbcTemplate).update(anyString(), eq(eventId));
    }

    @Test
    @DisplayName("BR-14: Should route auction.payment.timeout.v1 to notification, commerce, and fulfillment (/release)")
    void relaySingleEvent_whenPaymentTimeout_routesToAllThreeDownstreamServices() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.payment.timeout.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"reservationId\":\"RES-REMOTE-77\"}",
                "trace-3",
                0
        );

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        commerceServer.expect(requestTo(COMMERCE_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"status\":\"PROCESSED\"}", MediaType.APPLICATION_JSON));

        fulfillmentServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"status\":\"ACCEPTED\"}", MediaType.APPLICATION_JSON));

        fulfillmentServer.expect(requestTo(FULFILLMENT_URL + "/api/v1/internal/inventory/reservations/RES-REMOTE-77/release"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"status\":\"RELEASED\"}", MediaType.APPLICATION_JSON));

        job.relaySingleEvent(record);

        notificationServer.verify();
        commerceServer.verify();
        fulfillmentServer.verify();
    }

    @Test
    @DisplayName("Should mark event as DLQ when max retries (10) are exhausted")
    void relaySingleEvent_whenMaxRetriesExhausted_marksDlqPrefix() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.started.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\"}",
                "trace-dlq",
                OutboxRelayJob.MAX_RETRIES - 1
        );

        notificationServer.expect(requestTo(NOTIFICATION_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        job.relaySingleEvent(record);

        ArgumentCaptor<String> errorCaptor = ArgumentCaptor.forClass(String.class);
        verify(jdbcTemplate).update(anyString(), eq(OutboxRelayJob.MAX_RETRIES), errorCaptor.capture(), eq(eventId));
        assertThat(errorCaptor.getValue()).startsWith(OutboxRelayJob.DLQ_PREFIX);

        OutboxEventRecord exhausted = new OutboxEventRecord(
                eventId, "auction.started.v1", "{}", null, OutboxRelayJob.MAX_RETRIES
        );
        assertThat(job.isReadyForRetry(exhausted, Instant.now().plusSeconds(3600))).isFalse();
    }
}

