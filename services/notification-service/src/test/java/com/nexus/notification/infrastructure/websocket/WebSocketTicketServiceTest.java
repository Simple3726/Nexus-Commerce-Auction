package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.application.dto.WsTicketResponse;
import com.nexus.notification.application.port.WebSocketTicketPort.WsTicketPrincipalData;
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
import static org.mockito.Mockito.verifyNoInteractions;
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
        verify(valueOperations).set(eq("ws:ticket:" + response.getTicket()), eq(userId + ":BUYER"), any(Duration.class));
    }

    @Test
    void generateTicketWithRole_shouldNormalizeAndStoreRoleInRedis() {
        UUID userId = UUID.randomUUID();
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);

        WsTicketResponse response = ticketService.generateTicket(userId, "admin");

        assertNotNull(response.getTicket());
        assertEquals(60, response.getExpiresInSeconds());
        verify(valueOperations).set(eq("ws:ticket:" + response.getTicket()), eq(userId + ":ADMIN"), any(Duration.class));
    }

    @Test
    void validateAndConsumeTicket_validTicket_shouldAtomicallyConsumeAndReturnUserId() {
        UUID userId = UUID.randomUUID();
        String ticket = "test-ticket";
        String key = "ws:ticket:" + ticket;

        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.getAndDelete(key)).thenReturn(userId + ":SELLER");

        Optional<UUID> result = ticketService.validateAndConsumeTicket(ticket);

        assertTrue(result.isPresent());
        assertEquals(userId, result.get());
        verify(valueOperations).getAndDelete(key);
    }

    @Test
    void validateAndConsumeTicketWithRole_validTicket_shouldReturnUserIdAndRole() {
        UUID userId = UUID.randomUUID();
        String ticket = "valid-admin-ticket";
        String key = "ws:ticket:" + ticket;

        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.getAndDelete(key)).thenReturn(userId + ":ADMIN");

        Optional<WsTicketPrincipalData> result = ticketService.validateAndConsumeTicketWithRole(ticket);

        assertTrue(result.isPresent());
        assertEquals(userId, result.get().userId());
        assertEquals("ADMIN", result.get().role());
        verify(valueOperations).getAndDelete(key);
    }

    @Test
    void validateAndConsumeTicketWithRole_legacyPlainUuidPayload_shouldFailClosedToBuyer() {
        UUID userId = UUID.randomUUID();
        String ticket = "legacy-ticket-1";
        String key = "ws:ticket:" + ticket;

        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.getAndDelete(key)).thenReturn(userId.toString());

        Optional<WsTicketPrincipalData> result = ticketService.validateAndConsumeTicketWithRole(ticket);

        assertTrue(result.isPresent());
        assertEquals(userId, result.get().userId());
        assertEquals("BUYER", result.get().role());
    }

    @Test
    void validateAndConsumeTicketWithRole_jwtOrMalformedFormat_shouldRejectBeforeRedisLookup() {
        assertTrue(ticketService.validateAndConsumeTicketWithRole("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig").isEmpty());
        assertTrue(ticketService.validateAndConsumeTicketWithRole("ticket with spaces").isEmpty());
        assertTrue(ticketService.validateAndConsumeTicketWithRole("short").isEmpty());
        assertTrue(ticketService.validateAndConsumeTicketWithRole("a".repeat(65)).isEmpty());
        verifyNoInteractions(redisTemplate);
    }

    @Test
    void validateAndConsumeTicket_nullOrEmpty_shouldReturnEmpty() {
        assertTrue(ticketService.validateAndConsumeTicket(null).isEmpty());
        assertTrue(ticketService.validateAndConsumeTicket("").isEmpty());
        verifyNoInteractions(redisTemplate);
    }
}
