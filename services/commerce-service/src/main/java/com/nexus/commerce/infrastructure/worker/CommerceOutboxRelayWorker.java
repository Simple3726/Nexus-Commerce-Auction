package com.nexus.commerce.infrastructure.worker;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Transactional Outbox Relay Worker (kèm Exponential Backoff & Dead Letter Queue - DLQ).
 * Quét định kỳ bảng outbox_event và chuyển tiếp các sự kiện miền (order.paid.v1, order.cancelled.v1, order.refunded.v1)
 * sang notification-service, fulfillment-service (đối với order.cancelled.v1 để giải phóng tồn kho),
 * và auction-service (đối với đơn đấu giá có auctionId để đồng bộ trạng thái COMPLETED / UNPAID).
 * Áp dụng cơ chế Exponential Backoff khi downstream service lỗi để tránh quá tải CPU/Log,
 * và tự động chuyển sang trạng thái Dead Letter Queue (DLQ) khi vượt quá ngưỡng retry tối đa (10 lần).
 */
@Slf4j
@Component
public class CommerceOutboxRelayWorker {

    private static final String SOURCE_SERVICE = "commerce-service";
    private static final int BATCH_SIZE = 50;
    public static final int MAX_RETRIES = 10;
    public static final long MAX_BACKOFF_SECONDS = 300L;
    public static final String DLQ_PREFIX = "[DLQ_MAX_RETRIES_EXCEEDED] ";

    private final OutboxEventRepository outboxEventRepository;
    private final ObjectMapper objectMapper;
    private final RestClient notificationRestClient;
    private final RestClient fulfillmentRestClient;
    private final RestClient auctionRestClient;
    private final RestClient userRestClient;
    private final String internalToken;
    private final boolean relayEnabled;
    private final Map<UUID, Instant> nextRetryAtMap = new ConcurrentHashMap<>();

    @Autowired
    public CommerceOutboxRelayWorker(
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            @Value("${nexus.services.notification.url:http://localhost:8085}") String notificationUrl,
            @Value("${nexus.services.fulfillment.url:http://localhost:8086}") String fulfillmentUrl,
            @Value("${nexus.services.auction.url:http://localhost:8084}") String auctionUrl,
            @Value("${nexus.services.user.url:http://localhost:8081}") String userUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.outbox.relay-enabled:true}") boolean relayEnabled) {
        this(
                outboxEventRepository,
                objectMapper,
                RestClient.builder().baseUrl(notificationUrl).build(),
                RestClient.builder().baseUrl(fulfillmentUrl).build(),
                RestClient.builder().baseUrl(auctionUrl).build(),
                RestClient.builder().baseUrl(userUrl).build(),
                internalToken,
                relayEnabled
        );
    }

    public CommerceOutboxRelayWorker(
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            RestClient notificationRestClient,
            String internalToken,
            boolean relayEnabled) {
        this(
                outboxEventRepository,
                objectMapper,
                notificationRestClient,
                null,
                null,
                null,
                internalToken,
                relayEnabled
        );
    }

    public CommerceOutboxRelayWorker(
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            RestClient notificationRestClient,
            RestClient fulfillmentRestClient,
            String internalToken,
            boolean relayEnabled) {
        this(
                outboxEventRepository,
                objectMapper,
                notificationRestClient,
                fulfillmentRestClient,
                null,
                null,
                internalToken,
                relayEnabled
        );
    }

    public CommerceOutboxRelayWorker(
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            RestClient notificationRestClient,
            RestClient fulfillmentRestClient,
            RestClient auctionRestClient,
            String internalToken,
            boolean relayEnabled) {
        this(
                outboxEventRepository,
                objectMapper,
                notificationRestClient,
                fulfillmentRestClient,
                auctionRestClient,
                null,
                internalToken,
                relayEnabled
        );
    }

    public CommerceOutboxRelayWorker(
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            RestClient notificationRestClient,
            RestClient fulfillmentRestClient,
            RestClient auctionRestClient,
            RestClient userRestClient,
            String internalToken,
            boolean relayEnabled) {
        this.outboxEventRepository = outboxEventRepository;
        this.objectMapper = objectMapper;
        this.notificationRestClient = notificationRestClient;
        this.fulfillmentRestClient = fulfillmentRestClient;
        this.auctionRestClient = auctionRestClient;
        this.userRestClient = userRestClient;
        this.internalToken = internalToken;
        this.relayEnabled = relayEnabled;
    }

    @Scheduled(fixedDelayString = "${nexus.outbox.relay-ms:1000}")
    public void relayPendingEvents() {
        if (!relayEnabled) {
            return;
        }

        List<OutboxEvent> pending = outboxEventRepository.findPendingEvents(BATCH_SIZE);
        if (pending == null || pending.isEmpty()) {
            return;
        }

        Instant now = Instant.now();
        for (OutboxEvent event : pending) {
            if (!isReadyForRetry(event, now)) {
                continue;
            }
            relaySingleEvent(event);
        }
    }

    public void relaySingleEvent(OutboxEvent event) {
        try {
            Map<String, Object> payloadMap = objectMapper.readValue(
                    event.getPayload(),
                    new TypeReference<>() {}
            );

            if ("seller.disbursement.retry.v1".equals(event.getEventType())) {
                if (userRestClient == null) {
                    throw new IllegalStateException("userRestClient not configured for seller disbursement retry");
                }
                Map<String, Object> escrowReq = new HashMap<>();
                escrowReq.put("userId", payloadMap.get("sellerId"));
                escrowReq.put("operation", "CREDIT_SELLER");
                escrowReq.put("amount", payloadMap.get("amount"));
                escrowReq.put("referenceId", payloadMap.get("referenceId"));
                escrowReq.put("referenceType", "ESCROW_RELEASE");
                escrowReq.put("description", payloadMap.get("description"));

                userRestClient.post()
                        .uri("/api/v1/internal/wallets/escrow")
                        .header("X-Internal-Token", internalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(escrowReq)
                        .retrieve()
                        .toBodilessEntity();

                event.setPublishedAt(Instant.now());
                event.setLastError(null);
                outboxEventRepository.save(event);
                nextRetryAtMap.remove(event.getId());

                log.info("Successfully relayed seller disbursement retry outbox event [{}]", event.getId());
                return;
            }

            Map<String, Object> body = new HashMap<>();
            body.put("eventId", event.getId());
            body.put("eventType", event.getEventType());
            body.put("sourceService", SOURCE_SERVICE);
            body.put("payload", payloadMap);
            if (event.getTraceId() != null) {
                body.put("traceId", event.getTraceId());
            }

            // 1. Chuyển tiếp tới notification-service
            postToInternalEvents(notificationRestClient, body);

            // 2. Chuyển tiếp tới fulfillment-service:
            // - order.cancelled.v1 để nhả tồn kho
            // - order.paid.v1 để chốt trừ tồn kho
            if (("order.cancelled.v1".equals(event.getEventType()) || "order.paid.v1".equals(event.getEventType()))
                    && fulfillmentRestClient != null) {
                postToInternalEvents(fulfillmentRestClient, body);
            }

            // 3. Nếu là đơn đấu giá (order.paid.v1 / order.cancelled.v1 kèm auctionId), chuyển tiếp sang auction-service
            if (auctionRestClient != null
                    && ("order.paid.v1".equals(event.getEventType()) || "order.cancelled.v1".equals(event.getEventType()))
                    && (payloadMap.get("auctionId") != null || "AUCTION".equalsIgnoreCase(String.valueOf(payloadMap.get("source"))))) {
                postToInternalEvents(auctionRestClient, body);
            }

            event.setPublishedAt(Instant.now());
            event.setLastError(null);
            outboxEventRepository.save(event);
            nextRetryAtMap.remove(event.getId());

            log.info("Successfully relayed outbox event [{}] of type [{}]",
                    event.getId(), event.getEventType());

        } catch (Exception e) {
            int newRetryCount = event.getRetryCount() + 1;
            event.setRetryCount(newRetryCount);

            if (newRetryCount >= MAX_RETRIES) {
                event.setLastError(DLQ_PREFIX + e.getMessage());
                nextRetryAtMap.remove(event.getId());
                log.error("ALERT [DLQ]: Outbox event [{}] of type [{}] exhausted max retries ({}) and moved to Dead Letter Queue. Last error: {}",
                        event.getId(), event.getEventType(), MAX_RETRIES, e.getMessage());
            } else {
                long backoffSeconds = calculateBackoffSeconds(newRetryCount);
                Instant nextRetryAt = Instant.now().plusSeconds(backoffSeconds);
                nextRetryAtMap.put(event.getId(), nextRetryAt);
                event.setLastError(e.getMessage());
                log.warn("Failed to relay outbox event [{}] of type [{}] (attempt {}/{}). Next retry in {}s: {}",
                        event.getId(), event.getEventType(), newRetryCount, MAX_RETRIES, backoffSeconds, e.getMessage());
            }

            outboxEventRepository.save(event);
        }
    }

    boolean isReadyForRetry(OutboxEvent event, Instant now) {
        if (event.getRetryCount() >= MAX_RETRIES) {
            return false;
        }
        Instant nextRetryAt = nextRetryAtMap.get(event.getId());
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
}
