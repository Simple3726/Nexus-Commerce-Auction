package com.nexus.notification.interfaces.rest;

import com.nexus.common.security.CurrentUser;
import com.nexus.notification.application.dto.WsTicketResponse;
import com.nexus.notification.application.port.WebSocketTicketPort;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/notifications")
@Tag(name = "WebSocket Ticket", description = "Ticket generation for WebSocket authentication")
@SecurityRequirement(name = "bearerAuth")
public class WsTicketController {

    private final WebSocketTicketPort ticketPort;

    public WsTicketController(WebSocketTicketPort ticketPort) {
        this.ticketPort = ticketPort;
    }

    @PostMapping("/ws-ticket")
    @Operation(summary = "Generate a single-use 60s ticket for WebSocket handshake")
    public ResponseEntity<WsTicketResponse> generateTicket(Authentication authentication) {
        UUID userId = CurrentUser.id(authentication);
        String role = CurrentUser.role(authentication);
        return ResponseEntity.ok(ticketPort.generateTicket(userId, role));
    }
}
