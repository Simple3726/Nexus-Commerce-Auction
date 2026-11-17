package com.nexus.notification.application.port;

import com.nexus.notification.application.dto.WsTicketResponse;
import java.util.Optional;
import java.util.UUID;

public interface WebSocketTicketPort {

    record WsTicketPrincipalData(UUID userId, String role) {}

    default WsTicketResponse generateTicket(UUID userId) {
        return generateTicket(userId, "BUYER");
    }

    WsTicketResponse generateTicket(UUID userId, String role);

    Optional<UUID> validateAndConsumeTicket(String ticket);

    Optional<WsTicketPrincipalData> validateAndConsumeTicketWithRole(String ticket);
}
