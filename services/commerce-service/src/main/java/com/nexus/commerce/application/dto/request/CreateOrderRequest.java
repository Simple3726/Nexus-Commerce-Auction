package com.nexus.commerce.application.dto.request;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record CreateOrderRequest(
        @NotNull(message = "checkoutId is required")
        UUID checkoutId,
        String idempotencyKey,
        String shippingAddress,
        String paymentMethod,
        String note
) {}

