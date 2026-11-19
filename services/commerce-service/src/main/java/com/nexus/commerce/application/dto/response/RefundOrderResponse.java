package com.nexus.commerce.application.dto.response;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

@Builder
public record RefundOrderResponse(
        String ticketId,
        UUID orderId,
        String orderNumber,
        String status,
        String reason,
        String description,
        String refundMethod,
        Instant requestedAt,
        String message
) {}
