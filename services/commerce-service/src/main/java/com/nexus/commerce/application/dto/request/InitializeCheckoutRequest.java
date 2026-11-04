package com.nexus.commerce.application.dto.request;

import java.util.UUID;

public record InitializeCheckoutRequest(
        UUID cartId,
        String idempotencyKey
) {}

