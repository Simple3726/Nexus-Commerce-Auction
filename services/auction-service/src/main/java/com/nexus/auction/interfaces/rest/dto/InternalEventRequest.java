package com.nexus.auction.interfaces.rest.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.UUID;

/**
 * DTO nhận sự kiện liên dịch vụ (Cross-service Transactional Outbox -> Inbox).
 */
public record InternalEventRequest(
        @NotNull(message = "eventId is required")
        UUID eventId,

        @NotBlank(message = "eventType is required")
        String eventType,

        @NotBlank(message = "sourceService is required")
        String sourceService,

        @NotNull(message = "payload is required")
        Map<String, Object> payload,

        String traceId
) {}
