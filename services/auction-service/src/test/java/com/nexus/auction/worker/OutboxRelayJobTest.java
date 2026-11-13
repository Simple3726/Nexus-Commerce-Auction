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
    private MockRestServiceServer userServer;
    private RestClient notificationClient;
    private RestClient commerceClient;
    private RestClient fulfillmentClient;
    private RestClient userClient;
    private OutboxRelayJob job;

    private static final String NOTIFICATION_URL = "http://notification-service";
    private static final String COMMERCE_URL = "http://commerce-service";
    private static final String FULFILLMENT_URL = "http://fulfillment-service";
    private static final String USER_URL = "http://user-service";
    private static final String TOKEN = "test-internal-token";

    @BeforeEach
    void setUp() {
        RestClient.Builder notifBuilder = RestClient.builder().baseUrl(NOTIFICATION_URL);
        notificationServer = MockRestServiceServer.bindTo(notifBuilder).build();

        RestClient.Builder commerceBuilder = RestClient.builder().baseUrl(COMMERCE_URL);
        commerceServer = MockRestServiceServer.bindTo(commerceBuilder).build();

        RestClient.Builder fulfillmentBuilder = RestClient.builder().baseUrl(FULFILLMENT_URL);
        fulfillmentServer = MockRestServiceServer.bindTo(fulfillmentBuilder).build();

        RestClient.Builder userBuilder = RestClient.builder().baseUrl(USER_URL);
        userServer = MockRestServiceServer.bindTo(userBuilder).build();

        notificationClient = notifBuilder.build();
        commerceClient = commerceBuilder.build();
        fulfillmentClient = fulfillmentBuilder.build();
        userClient = userBuilder.build();

        job = new OutboxRelayJob(
                jdbcTemplate,
                objectMapper,
                notificationClient,
                commerceClient,
                fulfillmentClient,
                userClient,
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
    @DisplayName("BR-14: Should route auction.payment.timeout.v1 to notification, commerce, fulfillment (/release), and user-service")
    void relaySingleEvent_whenPaymentTimeout_routesToAllFourDownstreamServices() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.payment.timeout.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"reservationId\":\"RES-REMOTE-77\",\"winnerId\":\"" + UUID.randomUUID() + "\"}",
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

        userServer.expect(requestTo(USER_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", TOKEN))
                .andRespond(withSuccess("{\"success\":true,\"data\":{\"handled\":true,\"applied\":true}}", MediaType.APPLICATION_JSON));

        job.relaySingleEvent(record);

        notificationServer.verify();
        commerceServer.verify();
        fulfillmentServer.verify();
        userServer.verify();
        verify(jdbcTemplate).update(org.mockito.ArgumentMatchers.contains("SET published_at = CURRENT_TIMESTAMP"), eq(eventId));
    }

    @Test
    @DisplayName("Fan-out safety: When user-service fails on payment.timeout, published_at is not updated and retry count increments")
    void relaySingleEvent_whenPaymentTimeout_userFails_doesNotMarkPublishedAndIncrementsRetry() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.payment.timeout.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"reservationId\":\"RES-REMOTE-77\",\"winnerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-fail",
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

        userServer.expect(requestTo(USER_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());

        job.relaySingleEvent(record);

        notificationServer.verify();
        commerceServer.verify();
        fulfillmentServer.verify();
        userServer.verify();

        // Verify published_at was NOT set, but retry was incremented to 1
        verify(jdbcTemplate, org.mockito.Mockito.never()).update(org.mockito.ArgumentMatchers.contains("SET published_at = CURRENT_TIMESTAMP"), eq(eventId));
        verify(jdbcTemplate).update(org.mockito.ArgumentMatchers.contains("SET retry_count = ?"), eq(1), org.mockito.ArgumentMatchers.anyString(), eq(eventId));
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

    @Test
    @DisplayName("Rollout Safety: When event created before user route cutoff, user delivery is skipped")
    void relaySingleEvent_whenEventCreatedBeforeCutoff_skipsUserRoute() {
        UUID eventId = UUID.randomUUID();
        Instant cutoff = Instant.parse("2026-11-12T00:00:00Z");
        Instant historicalCreatedAt = cutoff.minusSeconds(3600);

        OutboxRelayJob gatedJob = new OutboxRelayJob(
                jdbcTemplate,
                objectMapper,
                notificationClient,
                commerceClient,
                fulfillmentClient,
                userClient,
                TOKEN,
                true,
                true,
                cutoff.toString()
        );

        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.payment.timeout.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"reservationId\":\"RES-REMOTE-77\",\"winnerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-hist",
                0,
                historicalCreatedAt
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

        // userServer should NOT receive any request!
        gatedJob.relaySingleEvent(record);

        notificationServer.verify();
        commerceServer.verify();
        fulfillmentServer.verify();
        // published_at marked successfully
        verify(jdbcTemplate).update(org.mockito.ArgumentMatchers.contains("SET published_at = CURRENT_TIMESTAMP"), eq(eventId));
    }

    @Test
    @DisplayName("Response verification: When user-service returns handled:false, relaySingleEvent fails and increments retry")
    void relaySingleEvent_whenUserReportsHandledFalse_failsAndIncrementsRetry() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.payment.timeout.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"reservationId\":\"RES-REMOTE-77\",\"winnerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-unhandled",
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

        userServer.expect(requestTo(USER_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"success\":true,\"data\":{\"handled\":false}}", MediaType.APPLICATION_JSON));

        job.relaySingleEvent(record);

        notificationServer.verify();
        commerceServer.verify();
        fulfillmentServer.verify();
        userServer.verify();

        verify(jdbcTemplate, org.mockito.Mockito.never()).update(org.mockito.ArgumentMatchers.contains("SET published_at = CURRENT_TIMESTAMP"), eq(eventId));
        verify(jdbcTemplate).update(org.mockito.ArgumentMatchers.contains("SET retry_count = ?"), eq(1), org.mockito.ArgumentMatchers.anyString(), eq(eventId));
    }

    @Test
    @DisplayName("Fail-closed: When userRestClient is null on payment timeout, job fails and increments retry")
    void relaySingleEvent_whenUserClientNull_failsClosedAndIncrementsRetry() {
        UUID eventId = UUID.randomUUID();
        OutboxRelayJob noUserJob = new OutboxRelayJob(
                jdbcTemplate,
                objectMapper,
                notificationClient,
                commerceClient,
                fulfillmentClient,
                null, // null user client
                TOKEN,
                true,
                true,
                Instant.EPOCH.toString()
        );

        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.payment.timeout.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"reservationId\":\"RES-REMOTE-77\",\"winnerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-no-user",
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

        noUserJob.relaySingleEvent(record);

        notificationServer.verify();
        commerceServer.verify();
        fulfillmentServer.verify();

        verify(jdbcTemplate, org.mockito.Mockito.never()).update(org.mockito.ArgumentMatchers.contains("SET published_at = CURRENT_TIMESTAMP"), eq(eventId));
        verify(jdbcTemplate).update(org.mockito.ArgumentMatchers.contains("SET retry_count = ?"), eq(1), org.mockito.ArgumentMatchers.anyString(), eq(eventId));
    }

    @Test
    @DisplayName("Blocker C: When User response is missing 'handled' field or malformed, job fails and increments retry")
    void relaySingleEvent_whenUserResponseMissingHandledField_failsAndIncrementsRetry() {
        UUID eventId = UUID.randomUUID();
        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.payment.timeout.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"reservationId\":\"RES-REMOTE-77\",\"winnerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-missing-handled",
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

        // Missing 'handled' field
        userServer.expect(requestTo(USER_URL + "/api/v1/internal/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"success\":true,\"data\":{\"status\":\"OK\"}}", MediaType.APPLICATION_JSON));

        job.relaySingleEvent(record);

        notificationServer.verify();
        commerceServer.verify();
        fulfillmentServer.verify();
        userServer.verify();

        verify(jdbcTemplate, org.mockito.Mockito.never()).update(org.mockito.ArgumentMatchers.contains("SET published_at = CURRENT_TIMESTAMP"), eq(eventId));
        verify(jdbcTemplate).update(org.mockito.ArgumentMatchers.contains("SET retry_count = ?"), eq(1), org.mockito.ArgumentMatchers.anyString(), eq(eventId));
    }

    @Test
    @DisplayName("Blocker C: Required destination semantics - eligible event with userRoute disabled fails closed and holds for retry")
    void relaySingleEvent_whenEligibleEventAndUserRouteDisabled_failsAndHoldsForRetry() {
        UUID eventId = UUID.randomUUID();
        Instant cutoff = Instant.parse("2026-11-12T00:00:00Z");
        Instant eligibleCreatedAt = cutoff.plusSeconds(3600);

        // Created with userRouteEnabled = false, but cutoff configured
        OutboxRelayJob disabledUserJob = new OutboxRelayJob(
                jdbcTemplate,
                objectMapper,
                notificationClient,
                commerceClient,
                fulfillmentClient,
                userClient,
                TOKEN,
                true,
                false, // userRoute disabled!
                cutoff.toString()
        );

        OutboxEventRecord record = new OutboxEventRecord(
                eventId,
                "auction.payment.timeout.v1",
                "{\"auctionId\":\"" + UUID.randomUUID() + "\",\"reservationId\":\"RES-REMOTE-77\",\"winnerId\":\"" + UUID.randomUUID() + "\"}",
                "trace-disabled-hold",
                0,
                eligibleCreatedAt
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

        // When userRoute is disabled, it must NOT skip and mark published! It must fail closed and hold!
        disabledUserJob.relaySingleEvent(record);

        notificationServer.verify();
        commerceServer.verify();
        fulfillmentServer.verify();

        verify(jdbcTemplate, org.mockito.Mockito.never()).update(org.mockito.ArgumentMatchers.contains("SET published_at = CURRENT_TIMESTAMP"), eq(eventId));
        verify(jdbcTemplate).update(org.mockito.ArgumentMatchers.contains("SET retry_count = ?"), eq(1), org.mockito.ArgumentMatchers.anyString(), eq(eventId));
    }
}

