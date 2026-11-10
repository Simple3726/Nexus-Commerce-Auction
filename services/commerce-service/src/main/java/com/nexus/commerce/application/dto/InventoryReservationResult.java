package com.nexus.commerce.application.dto;

import java.time.Instant;
import java.util.UUID;

public record InventoryReservationResult(
        UUID reservationId,
        String status,
        Instant expiresAt
) {
    public boolean isActive() {
        return "ACTIVE".equalsIgnoreCase(status);
    }
}

