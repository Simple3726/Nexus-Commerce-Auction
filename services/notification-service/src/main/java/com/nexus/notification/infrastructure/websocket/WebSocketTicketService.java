package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.application.dto.WsTicketResponse;
import com.nexus.notification.application.port.WebSocketTicketPort;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class WebSocketTicketService implements WebSocketTicketPort {

    private static final String TICKET_KEY_PREFIX = "ws:ticket:";
    private static final int TICKET_TTL_SECONDS = 60;

    private final StringRedisTemplate redisTemplate;

    public WebSocketTicketService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    @Override
    public WsTicketResponse generateTicket(UUID userId) {
        String ticket = UUID.randomUUID().toString();
        String key = TICKET_KEY_PREFIX + ticket;
        redisTemplate.opsForValue().set(key, userId.toString(), Duration.ofSeconds(TICKET_TTL_SECONDS));

        return WsTicketResponse.builder()
                .ticket(ticket)
                .expiresInSeconds(TICKET_TTL_SECONDS)
                .build();
    }

    @Override
    public Optional<UUID> validateAndConsumeTicket(String ticket) {
        if (ticket == null || ticket.isBlank()) {
            return Optional.empty();
        }

        String key = TICKET_KEY_PREFIX + ticket;
        String userIdStr = redisTemplate.opsForValue().get(key);
        if (userIdStr != null) {
            redisTemplate.delete(key);
            try {
                return Optional.of(UUID.fromString(userIdStr));
            } catch (IllegalArgumentException e) {
                return Optional.empty();
            }
        }
        return Optional.empty();
    }
}
