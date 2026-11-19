package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.application.dto.WsTicketResponse;
import com.nexus.notification.application.port.WebSocketTicketPort;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class WebSocketTicketService implements WebSocketTicketPort {

    private static final String TICKET_KEY_PREFIX = "ws:ticket:";
    private static final int TICKET_TTL_SECONDS = 60;
    private static final Pattern SAFE_TICKET_PATTERN = Pattern.compile("^[A-Za-z0-9\\-]{8,64}$");

    private final StringRedisTemplate redisTemplate;

    public WebSocketTicketService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    @Override
    public WsTicketResponse generateTicket(UUID userId, String role) {
        String ticket = UUID.randomUUID().toString();
        String key = TICKET_KEY_PREFIX + ticket;
        String normalizedRole = WsAuthenticatedPrincipal.normalizeRole(role);
        String value = userId.toString() + ":" + normalizedRole;
        redisTemplate.opsForValue().set(key, value, Duration.ofSeconds(TICKET_TTL_SECONDS));

        return WsTicketResponse.builder()
                .ticket(ticket)
                .expiresInSeconds(TICKET_TTL_SECONDS)
                .build();
    }

    @Override
    public Optional<UUID> validateAndConsumeTicket(String ticket) {
        return validateAndConsumeTicketWithRole(ticket).map(WsTicketPrincipalData::userId);
    }

    @Override
    public Optional<WsTicketPrincipalData> validateAndConsumeTicketWithRole(String ticket) {
        if (ticket == null || ticket.isBlank()) {
            return Optional.empty();
        }
        String trimmed = ticket.trim();
        // Reject malformed tokens (including JWTs containing '.' or oversized payloads) before touching Redis.
        if (!SAFE_TICKET_PATTERN.matcher(trimmed).matches()) {
            return Optional.empty();
        }

        String key = TICKET_KEY_PREFIX + trimmed;
        String storedValue = redisTemplate.opsForValue().getAndDelete(key);
        if (storedValue == null || storedValue.isBlank()) {
            return Optional.empty();
        }

        return parseStoredTicketValue(storedValue);
    }

    private Optional<WsTicketPrincipalData> parseStoredTicketValue(String storedValue) {
        String[] parts = storedValue.split(":", 2);
        try {
            UUID userId = UUID.fromString(parts[0].trim());
            // Fail-closed: legacy plain-UUID tickets default to non-admin role.
            String role = parts.length == 2 ? WsAuthenticatedPrincipal.normalizeRole(parts[1]) : "BUYER";
            return Optional.of(new WsTicketPrincipalData(userId, role));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
