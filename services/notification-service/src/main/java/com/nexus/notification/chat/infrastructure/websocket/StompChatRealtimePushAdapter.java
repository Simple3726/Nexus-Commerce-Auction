package com.nexus.notification.chat.infrastructure.websocket;

import com.nexus.notification.chat.application.dto.event.ChatMessageWsEvent;
import com.nexus.notification.chat.application.dto.event.ChatReadReceiptWsEvent;
import com.nexus.notification.chat.application.port.out.ChatRealtimePushPort;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

/**
 * STOMP adapter pushing chat events strictly to authenticated per-user queues
 * (/user/{userId}/queue/chat.messages and /user/{userId}/queue/chat.read).
 * Exceptions are rethrown cleanly so the outbox lease can be released for exponential backoff retry.
 */
@Component
public class StompChatRealtimePushAdapter implements ChatRealtimePushPort {

    private static final Logger log = LoggerFactory.getLogger(StompChatRealtimePushAdapter.class);

    public static final String USER_CHAT_MESSAGES_QUEUE = "/queue/chat.messages";
    public static final String USER_CHAT_READ_QUEUE = "/queue/chat.read";

    private final SimpMessagingTemplate messagingTemplate;

    public StompChatRealtimePushAdapter(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    public void pushChatMessage(UUID recipientUserId, ChatMessageWsEvent event) {
        if (recipientUserId == null || event == null) {
            return;
        }
        log.debug("Dispatching chat message eventId={} to user={}", event.eventId(), recipientUserId);
        messagingTemplate.convertAndSendToUser(recipientUserId.toString(), USER_CHAT_MESSAGES_QUEUE, event);
    }

    @Override
    public void pushReadReceipt(UUID recipientUserId, ChatReadReceiptWsEvent event) {
        if (recipientUserId == null || event == null) {
            return;
        }
        log.debug("Dispatching chat read receipt eventId={} to user={}", event.eventId(), recipientUserId);
        messagingTemplate.convertAndSendToUser(recipientUserId.toString(), USER_CHAT_READ_QUEUE, event);
    }
}
