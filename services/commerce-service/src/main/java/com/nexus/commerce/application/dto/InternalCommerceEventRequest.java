package com.nexus.commerce.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.UUID;

/**
 * DTO nhận sự kiện liên dịch vụ (Cross-service Outbox -> Inbox) tại {@code commerce-service}.
 */
public record InternalCommerceEventRequest(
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
