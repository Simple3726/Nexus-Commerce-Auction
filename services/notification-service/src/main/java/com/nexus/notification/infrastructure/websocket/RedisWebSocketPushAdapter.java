package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.application.port.WebSocketPushPort;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
public class RedisWebSocketPushAdapter implements WebSocketPushPort {

    private static final Logger log = LoggerFactory.getLogger(RedisWebSocketPushAdapter.class);

    private final SimpMessagingTemplate messagingTemplate;

    public RedisWebSocketPushAdapter(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    public void pushToUser(UUID userId, Object payload) {
        log.info("Pushing notification to user [{}] via STOMP /user/{}/queue/notifications", userId, userId);
        try {
            messagingTemplate.convertAndSendToUser(userId.toString(), "/queue/notifications", payload);
        } catch (Exception e) {
            log.error("Failed to push STOMP message to user {}: {}", userId, e.getMessage());
        }
    }

    @Override
    public void pushBroadcast(String destination, Object payload) {
        log.info("Pushing broadcast notification to destination [{}]", destination);
        try {
            messagingTemplate.convertAndSend(destination, payload);
        } catch (Exception e) {
            log.error("Failed to broadcast STOMP message to {}: {}", destination, e.getMessage());
        }
    }
}
