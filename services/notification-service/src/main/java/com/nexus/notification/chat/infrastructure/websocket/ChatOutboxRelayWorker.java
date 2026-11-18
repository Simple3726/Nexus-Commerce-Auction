package com.nexus.notification.chat.infrastructure.websocket;

import com.nexus.notification.chat.application.service.ChatOutboxDispatcherService;
import jakarta.annotation.PreDestroy;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Periodic lease-based outbox poller guaranteeing at-least-once delivery recovery
 * after fast-path misses, JVM crashes, broker outages, or expired PROCESSING leases.
 */
@Component
public class ChatOutboxRelayWorker {

    private final ChatOutboxDispatcherService dispatcher;

    public ChatOutboxRelayWorker(ChatOutboxDispatcherService dispatcher) {
        this.dispatcher = dispatcher;
    }

    @Scheduled(fixedDelayString = "${nexus.chat.outbox.poll-delay-ms:3000}")
    public void relayPendingAndExpiredEvents() {
        dispatcher.pollAndDispatchBatch();
    }

    @PreDestroy
    public void onShutdown() {
        dispatcher.initiateShutdown();
    }
}
