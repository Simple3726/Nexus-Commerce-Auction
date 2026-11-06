package com.nexus.commerce.application.dto.response;

import java.time.Instant;
import java.util.UUID;

public record OrderStatusHistoryResponse(
        UUID historyId,
        String oldStatus,
        String oldStatusLabel,
        String newStatus,
        String newStatusLabel,
        UUID changedBy,
        String actorRole,
        Instant changedAt,
        String note
) {}

