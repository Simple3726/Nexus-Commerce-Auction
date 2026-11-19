package com.nexus.notification.infrastructure.websocket;

import com.nexus.notification.application.port.WebSocketTicketPort;
import java.security.Principal;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

/**
 * STOMP inbound channel security interceptor enforcing:
 * - Single-use ws-ticket validation on CONNECT / STOMP frames (supports Authorization: Bearer, ticket, passcode)
 * - Authenticated Principal binding derived strictly from server-side ticket data
 * - Strict destination allowlist on SUBSCRIBE (/user/queue/notifications, /user/queue/chat.messages,
 *   /user/queue/chat.read, and server-verified ADMIN-only /topic/admin/notifications)
 * - Blocking client-originated STOMP SEND frames to server-managed destinations
 */
@Component
public class StompAuthChannelInterceptor implements ChannelInterceptor {

    private static final Logger log = LoggerFactory.getLogger(StompAuthChannelInterceptor.class);

    private static final String BEARER_PREFIX = "bearer ";
    private static final String ADMIN_NOTIFICATIONS_TOPIC = "/topic/admin/notifications";
    private static final String ADMIN_ORDERS_TOPIC = "/topic/admin/orders";
    private static final Set<String> USER_ALLOWED_SUBSCRIPTIONS = Set.of(
            "/user/queue/notifications",
            "/user/queue/orders",
            "/user/queue/chat.messages",
            "/user/queue/chat.read"
    );

    private final WebSocketTicketPort ticketPort;

    public StompAuthChannelInterceptor(WebSocketTicketPort ticketPort) {
        this.ticketPort = ticketPort;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        StompCommand command = accessor.getCommand();
        if (StompCommand.CONNECT.equals(command) || StompCommand.STOMP.equals(command)) {
            handleConnect(message, accessor);
        } else if (StompCommand.SUBSCRIBE.equals(command)) {
            handleSubscribe(message, accessor);
        } else if (StompCommand.SEND.equals(command)) {
            handleSend(message, accessor);
        }

        return message;
    }

    private void handleConnect(Message<?> message, StompHeaderAccessor accessor) {
        String ticket = extractTicket(accessor);
        if (ticket == null) {
            log.warn("Rejected STOMP CONNECT without valid ticket header");
            throw new MessageDeliveryException(message, "WS_AUTH_FAILED: WebSocket ticket is required");
        }

        Optional<WebSocketTicketPort.WsTicketPrincipalData> principalDataOpt =
                ticketPort.validateAndConsumeTicketWithRole(ticket);
        if (principalDataOpt.isEmpty()) {
            log.warn("Rejected STOMP CONNECT due to invalid, expired, or reused ticket");
            throw new MessageDeliveryException(message, "WS_AUTH_FAILED: Invalid, expired, or reused WebSocket ticket");
        }

        WebSocketTicketPort.WsTicketPrincipalData data = principalDataOpt.get();
        accessor.setUser(new WsAuthenticatedPrincipal(data.userId(), data.role()));
    }

    private void handleSubscribe(Message<?> message, StompHeaderAccessor accessor) {
        Principal principal = accessor.getUser();
        if (principal == null) {
            log.warn("Rejected unauthenticated STOMP SUBSCRIBE attempt");
            throw new MessageDeliveryException(message, "WS_UNAUTHENTICATED_SUBSCRIBE: Authentication required");
        }

        String destination = accessor.getDestination();
        if (destination == null || destination.isBlank()) {
            throw new MessageDeliveryException(message, "WS_FORBIDDEN_DESTINATION: Missing subscription destination");
        }

        String normalizedDest = destination.trim();
        if (USER_ALLOWED_SUBSCRIPTIONS.contains(normalizedDest)) {
            return;
        }

        if (ADMIN_NOTIFICATIONS_TOPIC.equals(normalizedDest) || ADMIN_ORDERS_TOPIC.equals(normalizedDest)) {
            if (principal instanceof WsAuthenticatedPrincipal authPrincipal && authPrincipal.isAdmin()) {
                return;
            }
            log.warn("Rejected non-admin STOMP SUBSCRIBE to admin topic [{}] for user {}", normalizedDest, principal.getName());
            throw new MessageDeliveryException(message, "WS_FORBIDDEN_DESTINATION: Admin role required");
        }

        log.warn("Rejected unauthorized STOMP SUBSCRIBE destination [{}] for user {}", normalizedDest, principal.getName());
        throw new MessageDeliveryException(message, "WS_FORBIDDEN_DESTINATION: Subscription destination not allowed");
    }

    private void handleSend(Message<?> message, StompHeaderAccessor accessor) {
        Principal principal = accessor.getUser();
        if (principal == null) {
            throw new MessageDeliveryException(message, "WS_UNAUTHENTICATED_SEND: Authentication required");
        }

        String destination = accessor.getDestination();
        log.warn("Rejected client STOMP SEND to [{}] from user {}", destination, principal.getName());
        throw new MessageDeliveryException(message, "WS_CLIENT_SEND_NOT_ALLOWED: Direct client STOMP SEND is disabled");
    }

    private String extractTicket(StompHeaderAccessor accessor) {
        String authHeader = accessor.getFirstNativeHeader("Authorization");
        if (authHeader == null) {
            authHeader = accessor.getFirstNativeHeader("authorization");
        }
        if (authHeader != null) {
            String trimmedAuth = authHeader.trim();
            if (trimmedAuth.length() > BEARER_PREFIX.length()
                    && trimmedAuth.regionMatches(true, 0, BEARER_PREFIX, 0, BEARER_PREFIX.length())) {
                String bearerToken = trimmedAuth.substring(BEARER_PREFIX.length()).trim();
                return bearerToken.isEmpty() ? null : bearerToken;
            }
            // Do not silently fall back if an explicit non-Bearer Authorization header was supplied.
            return null;
        }

        String ticketHeader = accessor.getFirstNativeHeader("ticket");
        if (ticketHeader != null && !ticketHeader.isBlank()) {
            return ticketHeader.trim();
        }

        String passcode = accessor.getPasscode();
        if (passcode != null && !passcode.isBlank()) {
            return passcode.trim();
        }
        return null;
    }
}
