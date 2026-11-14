package com.nexus.commerce.application.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;

import java.util.List;
import java.util.UUID;

public record InitializeCheckoutRequest(
        UUID cartId,
        String idempotencyKey,
        @JsonAlias({"selectedCartItemIds", "selected_cart_item_ids", "cart_item_ids"})
        List<UUID> cartItemIds,
        Boolean selective
) {
    public InitializeCheckoutRequest(UUID cartId, String idempotencyKey) {
        this(cartId, idempotencyKey, null, null);
    }

    public InitializeCheckoutRequest(UUID cartId, String idempotencyKey, List<UUID> cartItemIds) {
        this(cartId, idempotencyKey, cartItemIds, null);
    }
}

