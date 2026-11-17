package com.nexus.notification.infrastructure.websocket;

import java.security.Principal;
import java.util.Objects;
import java.util.UUID;

/**
 * Server-verified authenticated WebSocket Principal bound during STOMP CONNECT
 * from a single-use Redis ws-ticket.
 */
public final class WsAuthenticatedPrincipal implements Principal {

    private final UUID userId;
    private final String role;

    public WsAuthenticatedPrincipal(UUID userId, String role) {
        this.userId = Objects.requireNonNull(userId, "userId must not be null");
        this.role = normalizeRole(role);
    }

    @Override
    public String getName() {
        return userId.toString();
    }

    public UUID getUserId() {
        return userId;
    }

    public String getRole() {
        return role;
    }

    public boolean isAdmin() {
        return "ADMIN".equalsIgnoreCase(role);
    }

    public static String normalizeRole(String role) {
        if (role == null || role.isBlank()) {
            return "BUYER";
        }
        return role.trim().toUpperCase();
    }
}
