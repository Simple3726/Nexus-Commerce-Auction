package com.nexus.notification.infrastructure.websocket;

import java.security.Principal;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final WebSocketTicketService ticketService;

    public WebSocketConfig(WebSocketTicketService ticketService) {
        this.ticketService = ticketService;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        // Enable simple in-memory broker for user queues and topics
        config.enableSimpleBroker("/topic", "/queue");
        config.setApplicationDestinationPrefixes("/app");
        config.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*");
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*")
                .withSockJS();
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (accessor != null && StompCommand.CONNECT.equals(accessor.getCommand())) {
                    // Extract ticket from STOMP header or query params
                    String ticket = accessor.getFirstNativeHeader("ticket");
                    if (ticket == null || ticket.isBlank()) {
                        // Check passcodes or query params
                        String passcode = accessor.getPasscode();
                        if (passcode != null && !passcode.isBlank()) {
                            ticket = passcode;
                        }
                    }

                    if (ticket != null) {
                        Optional<UUID> userIdOpt = ticketService.validateAndConsumeTicket(ticket);
                        if (userIdOpt.isPresent()) {
                            String userIdStr = userIdOpt.get().toString();
                            Principal userPrincipal = () -> userIdStr;
                            accessor.setUser(userPrincipal);
                        }
                    }
                } else if (accessor != null && StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
                    String destination = accessor.getDestination();
                    if (destination != null && destination.startsWith("/topic/admin")) {
                        Principal user = accessor.getUser();
                        if (user == null) {
                            throw new IllegalArgumentException("Unauthorized subscription to admin topic: authentication required");
                        }
                    }
                }
                return message;
            }
        });
    }
}
