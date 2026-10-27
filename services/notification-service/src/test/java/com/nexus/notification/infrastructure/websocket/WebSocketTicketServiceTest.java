package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.application.dto.WsTicketResponse;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WebSocketTicketServiceTest {

    @Mock
    private StringRedisTemplate redisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    private WebSocketTicketService ticketService;

    @BeforeEach
    void setUp() {
        ticketService = new WebSocketTicketService(redisTemplate);
    }

    @Test
    void generateTicket_shouldStoreInRedisWithTtl() {
        UUID userId = UUID.randomUUID();
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        WsTicketResponse response = ticketService.generateTicket(userId);

        assertNotNull(response.getTicket());
        assertEquals(60, response.getExpiresInSeconds());
        verify(valueOperations).set(eq("ws:ticket:" + response.getTicket()), eq(userId.toString()), any(Duration.class));
    }

    @Test
    void validateAndConsumeTicket_validTicket_shouldReturnUserIdAndDelete() {
        UUID userId = UUID.randomUUID();
        String ticket = "test-ticket";
        String key = "ws:ticket:" + ticket;

        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(key)).thenReturn(userId.toString());

        Optional<UUID> result = ticketService.validateAndConsumeTicket(ticket);

        assertTrue(result.isPresent());
        assertEquals(userId, result.get());
        verify(redisTemplate).delete(key);
    }

    @Test
    void validateAndConsumeTicket_nullOrEmpty_shouldReturnEmpty() {
        assertTrue(ticketService.validateAndConsumeTicket(null).isEmpty());
        assertTrue(ticketService.validateAndConsumeTicket("").isEmpty());
    }
}
