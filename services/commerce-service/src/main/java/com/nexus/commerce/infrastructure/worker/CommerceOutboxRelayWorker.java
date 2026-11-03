package com.nexus.commerce.infrastructure.worker;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Transactional Outbox Relay Worker.
 * Quét định kỳ bảng outbox_event và chuyển tiếp các sự kiện miền (ví dụ: order.paid.v1, order.cancelled.v1)
 * sang notification-service (và các microservices liên quan) thông qua Transactional Inbox API.
 */
@Slf4j
@Component
public class CommerceOutboxRelayWorker {

    private static final String SOURCE_SERVICE = "commerce-service";
    private static final int BATCH_SIZE = 50;

    private final OutboxEventRepository outboxEventRepository;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final String internalToken;
    private final boolean relayEnabled;

    public CommerceOutboxRelayWorker(
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            @Value("${nexus.services.notification.url:http://localhost:8085}") String notificationUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
            @Value("${nexus.outbox.relay-enabled:true}") boolean relayEnabled) {
        this(
                outboxEventRepository,
                objectMapper,
                RestClient.builder().baseUrl(notificationUrl).build(),
                internalToken,
                relayEnabled
        );
    }

    public CommerceOutboxRelayWorker(
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            RestClient restClient,
            String internalToken,
            boolean relayEnabled) {
        this.outboxEventRepository = outboxEventRepository;
        this.objectMapper = objectMapper;
        this.restClient = restClient;
        this.internalToken = internalToken;
        this.relayEnabled = relayEnabled;
    }

    @Scheduled(fixedDelayString = "${nexus.outbox.relay-ms:2000}")
    public void relayPendingEvents() {
        if (!relayEnabled) {
            return;
        }

        List<OutboxEvent> pending = outboxEventRepository.findPendingEvents(BATCH_SIZE);
        if (pending == null || pending.isEmpty()) {
            return;
        }

        log.debug("Found [{}] pending commerce outbox event(s) to relay", pending.size());

        for (OutboxEvent event : pending) {
            relaySingleEvent(event);
        }
    }

    public void relaySingleEvent(OutboxEvent event) {
        try {
            Map<String, Object> payloadMap = objectMapper.readValue(
                    event.getPayload(),
                    new TypeReference<>() {}
            );

            Map<String, Object> body = new HashMap<>();
            body.put("eventId", event.getId());
            body.put("eventType", event.getEventType());
            body.put("sourceService", SOURCE_SERVICE);
            body.put("payload", payloadMap);
            if (event.getTraceId() != null) {
                body.put("traceId", event.getTraceId());
            }

            restClient.post()
                    .uri("/api/v1/internal/events")
                    .header("X-Internal-Token", internalToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();

            event.setPublishedAt(Instant.now());
            event.setLastError(null);
            outboxEventRepository.save(event);

            log.info("Successfully relayed outbox event [{}] of type [{}] to notification-service",
                    event.getId(), event.getEventType());

        } catch (Exception e) {
            log.warn("Failed to relay outbox event [{}] of type [{}]: {}",
                    event.getId(), event.getEventType(), e.getMessage());

            event.setRetryCount(event.getRetryCount() + 1);
            event.setLastError(e.getMessage());
            outboxEventRepository.save(event);
        }
    }
}

