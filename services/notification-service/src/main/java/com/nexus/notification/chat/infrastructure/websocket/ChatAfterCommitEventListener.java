package com.nexus.notification.chat.infrastructure.websocket;

import com.nexus.notification.chat.application.dto.event.ChatOutboxCreatedInternalEvent;
import com.nexus.notification.chat.application.service.ChatOutboxDispatcherService;
import jakarta.annotation.PreDestroy;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Fast-path listener reacting strictly AFTER_COMMIT to newly persisted chat outbox events.
 * Offloads execution onto a virtual-thread executor so the committing request releases
 * its Hikari DB connection cleanly before atomic outbox claim/dispatch begins.
 */
@Component
public class ChatAfterCommitEventListener {

    private static final Logger log = LoggerFactory.getLogger(ChatAfterCommitEventListener.class);

    private final ChatOutboxDispatcherService dispatcher;
    private final boolean fastPathEnabled;
    private final ExecutorService executor;
    private final boolean ownsExecutor;

    @Autowired
    public ChatAfterCommitEventListener(
            ChatOutboxDispatcherService dispatcher,
            @Value("${nexus.chat.outbox.fast-path-enabled:true}") boolean fastPathEnabled
    ) {
        this.dispatcher = dispatcher;
        this.fastPathEnabled = fastPathEnabled;
        this.executor = Executors.newVirtualThreadPerTaskExecutor();
        this.ownsExecutor = true;
    }

    ChatAfterCommitEventListener(
            ChatOutboxDispatcherService dispatcher,
            boolean fastPathEnabled,
            ExecutorService customExecutor
    ) {
        this.dispatcher = dispatcher;
        this.fastPathEnabled = fastPathEnabled;
        this.executor = customExecutor;
        this.ownsExecutor = false;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onChatOutboxCreated(ChatOutboxCreatedInternalEvent event) {
        if (!fastPathEnabled || event == null || event.eventId() == null) {
            return;
        }
        try {
            executor.execute(() -> dispatcher.dispatchSingleAfterCommit(event.eventId()));
        } catch (RuntimeException ex) {
            // Non-fatal: polling ChatOutboxRelayWorker recovers any PENDING event within poll-delay-ms
            log.debug("Fast-path task submission rejected for outbox eventId={}: {}",
                    event.eventId(), ex.getMessage());
        }
    }

    @PreDestroy
    public void shutdown() {
        if (ownsExecutor && executor != null) {
            executor.shutdown();
            try {
                if (!executor.awaitTermination(5, TimeUnit.SECONDS)) {
                    executor.shutdownNow();
                }
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                executor.shutdownNow();
            }
        }
    }
}
