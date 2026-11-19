package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.application.port.WebSocketTicketPort;
import com.nexus.notification.application.port.WebSocketTicketPort.WsTicketPrincipalData;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StompAuthChannelInterceptorTest {

    @Mock
    private WebSocketTicketPort ticketPort;

    @Mock
    private MessageChannel channel;

    private StompAuthChannelInterceptor interceptor;

    @BeforeEach
    void setUp() {
        interceptor = new StompAuthChannelInterceptor(ticketPort);
    }

    @Test
    void connect_withAuthorizationBearerHeader_shouldAuthenticatePrincipal() {
        UUID userId = UUID.randomUUID();
        String ticket = "valid-ticket-1234";
        when(ticketPort.validateAndConsumeTicketWithRole(ticket))
                .thenReturn(Optional.of(new WsTicketPrincipalData(userId, "BUYER")));

        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.setNativeHeader("Authorization", "Bearer " + ticket);
        accessor.setLeaveMutable(true);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        interceptor.preSend(msg, channel);

        verify(ticketPort).validateAndConsumeTicketWithRole(ticket);
        WsAuthenticatedPrincipal principal = assertInstanceOf(WsAuthenticatedPrincipal.class, accessor.getUser());
        assertEquals(userId.toString(), principal.getName());
        assertEquals("BUYER", principal.getRole());
    }

    @Test
    void connect_withLowercaseAuthorizationHeader_shouldAuthenticatePrincipal() {
        UUID userId = UUID.randomUUID();
        String ticket = "lower-ticket-1234";
        when(ticketPort.validateAndConsumeTicketWithRole(ticket))
                .thenReturn(Optional.of(new WsTicketPrincipalData(userId, "ADMIN")));

        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.STOMP);
        accessor.setNativeHeader("authorization", "bearer " + ticket);
        accessor.setLeaveMutable(true);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        interceptor.preSend(msg, channel);

        WsAuthenticatedPrincipal principal = assertInstanceOf(WsAuthenticatedPrincipal.class, accessor.getUser());
        assertTrue(principal.isAdmin());
    }

    @Test
    void connect_withLegacyTicketOrPasscodeHeaders_shouldFallbackOnlyWhenAuthorizationAbsent() {
        UUID userId = UUID.randomUUID();
        when(ticketPort.validateAndConsumeTicketWithRole("legacy-ticket-123"))
                .thenReturn(Optional.of(new WsTicketPrincipalData(userId, "SELLER")));
        when(ticketPort.validateAndConsumeTicketWithRole("passcode-ticket-1"))
                .thenReturn(Optional.of(new WsTicketPrincipalData(userId, "BUYER")));

        StompHeaderAccessor ticketAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        ticketAccessor.setNativeHeader("ticket", "legacy-ticket-123");
        ticketAccessor.setLeaveMutable(true);
        interceptor.preSend(MessageBuilder.createMessage(new byte[0], ticketAccessor.getMessageHeaders()), channel);
        assertEquals(userId.toString(), ticketAccessor.getUser().getName());

        StompHeaderAccessor passcodeAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        passcodeAccessor.setPasscode("passcode-ticket-1");
        passcodeAccessor.setLeaveMutable(true);
        interceptor.preSend(MessageBuilder.createMessage(new byte[0], passcodeAccessor.getMessageHeaders()), channel);
        assertEquals(userId.toString(), passcodeAccessor.getUser().getName());
    }

    @Test
    void connect_withNonBearerAuthorization_shouldRejectWithoutFallbackToTicketHeader() {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.setNativeHeader("Authorization", "Basic dXNlcjpwYXNz");
        accessor.setNativeHeader("ticket", "fallback-should-not-run");
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        MessageDeliveryException ex = assertThrows(
                MessageDeliveryException.class,
                () -> interceptor.preSend(msg, channel));

        assertTrue(ex.getMessage().contains("WS_AUTH_FAILED"));
        verifyNoInteractions(ticketPort);
    }

    @Test
    void connect_withoutTicketOrWithInvalidTicket_shouldThrowMessageDeliveryException() {
        StompHeaderAccessor missingAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        Message<byte[]> missingMsg = MessageBuilder.createMessage(new byte[0], missingAccessor.getMessageHeaders());

        MessageDeliveryException missingEx = assertThrows(
                MessageDeliveryException.class,
                () -> interceptor.preSend(missingMsg, channel));
        assertTrue(missingEx.getMessage().contains("WS_AUTH_FAILED"));

        when(ticketPort.validateAndConsumeTicketWithRole("expired-ticket-12")).thenReturn(Optional.empty());
        StompHeaderAccessor invalidAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        invalidAccessor.setNativeHeader("Authorization", "Bearer expired-ticket-12");
        Message<byte[]> invalidMsg = MessageBuilder.createMessage(new byte[0], invalidAccessor.getMessageHeaders());

        MessageDeliveryException invalidEx = assertThrows(
                MessageDeliveryException.class,
                () -> interceptor.preSend(invalidMsg, channel));
        assertTrue(invalidEx.getMessage().contains("WS_AUTH_FAILED"));
    }

    @Test
    void subscribe_userAllowedDestinations_shouldPassForAuthenticatedUser() {
        WsAuthenticatedPrincipal buyer = new WsAuthenticatedPrincipal(UUID.randomUUID(), "BUYER");
        for (String dest : new String[]{
                "/user/queue/notifications",
                "/user/queue/chat.messages",
                "/user/queue/chat.read"
        }) {
            StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
            accessor.setUser(buyer);
            accessor.setDestination(dest);
            Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
            interceptor.preSend(msg, channel);
        }
    }

    @Test
    void subscribe_adminTopic_shouldAllowAdminAndRejectNonAdmin() {
        WsAuthenticatedPrincipal admin = new WsAuthenticatedPrincipal(UUID.randomUUID(), "ADMIN");
        StompHeaderAccessor adminSub = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        adminSub.setUser(admin);
        adminSub.setDestination("/topic/admin/notifications");
        interceptor.preSend(MessageBuilder.createMessage(new byte[0], adminSub.getMessageHeaders()), channel);

        WsAuthenticatedPrincipal buyer = new WsAuthenticatedPrincipal(UUID.randomUUID(), "BUYER");
        StompHeaderAccessor buyerSub = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        buyerSub.setUser(buyer);
        buyerSub.setDestination("/topic/admin/notifications");
        Message<byte[]> buyerMsg = MessageBuilder.createMessage(new byte[0], buyerSub.getMessageHeaders());

        MessageDeliveryException ex = assertThrows(
                MessageDeliveryException.class,
                () -> interceptor.preSend(buyerMsg, channel));
        assertTrue(ex.getMessage().contains("WS_FORBIDDEN_DESTINATION"));
    }

    @Test
    void subscribe_unauthenticatedOrOtherUserQueue_shouldBeRejected() {
        StompHeaderAccessor anonSub = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        anonSub.setDestination("/user/queue/notifications");
        assertThrows(
                MessageDeliveryException.class,
                () -> interceptor.preSend(MessageBuilder.createMessage(new byte[0], anonSub.getMessageHeaders()), channel));

        WsAuthenticatedPrincipal userA = new WsAuthenticatedPrincipal(UUID.randomUUID(), "BUYER");
        UUID otherId = UUID.randomUUID();
        for (String forbiddenDest : new String[]{
                "/user/" + otherId + "/queue/notifications",
                "/user/" + otherId + "/queue/chat.messages",
                "/topic/chat." + UUID.randomUUID(),
                "/queue/chat.messages",
                ""
        }) {
            StompHeaderAccessor sub = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
            sub.setUser(userA);
            sub.setDestination(forbiddenDest);
            assertThrows(
                    MessageDeliveryException.class,
                    () -> interceptor.preSend(MessageBuilder.createMessage(new byte[0], sub.getMessageHeaders()), channel));
        }
    }

    @Test
    void send_clientOriginatingSend_shouldBeRejectedForAuthenticatedAndUnauthenticatedUsers() {
        WsAuthenticatedPrincipal buyer = new WsAuthenticatedPrincipal(UUID.randomUUID(), "BUYER");
        for (String dest : new String[]{
                "/topic/admin/notifications",
                "/user/queue/notifications",
                "/app/chat.send"
        }) {
            StompHeaderAccessor send = StompHeaderAccessor.create(StompCommand.SEND);
            send.setUser(buyer);
            send.setDestination(dest);
            MessageDeliveryException ex = assertThrows(
                    MessageDeliveryException.class,
                    () -> interceptor.preSend(MessageBuilder.createMessage(new byte[0], send.getMessageHeaders()), channel));
            assertTrue(ex.getMessage().contains("WS_CLIENT_SEND_NOT_ALLOWED"));
        }

        StompHeaderAccessor anonSend = StompHeaderAccessor.create(StompCommand.SEND);
        anonSend.setDestination("/topic/admin/notifications");
        MessageDeliveryException ex = assertThrows(
                MessageDeliveryException.class,
                () -> interceptor.preSend(MessageBuilder.createMessage(new byte[0], anonSend.getMessageHeaders()), channel));
        assertTrue(ex.getMessage().contains("WS_UNAUTHENTICATED_SEND"));
    }
}
