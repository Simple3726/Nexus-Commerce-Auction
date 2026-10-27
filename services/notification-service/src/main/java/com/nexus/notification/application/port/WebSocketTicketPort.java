package com.nexus.notification.application.port;

import com.nexus.notification.application.dto.WsTicketResponse;
import java.util.Optional;
import java.util.UUID;

public interface WebSocketTicketPort {
    WsTicketResponse generateTicket(UUID userId);
    Optional<UUID> validateAndConsumeTicket(String ticket);
}
