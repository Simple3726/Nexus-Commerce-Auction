package com.nexus.commerce.application.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.util.UUID;

public record CartItemResponse(
        @JsonProperty("cart_item_id")
        UUID cartItemId,

        @JsonProperty("product_id")
        UUID productId,

        @JsonProperty("qty")
        int qty,

        @JsonProperty("price")
        BigDecimal price,

        @JsonProperty("currency")
        String currency
) {}
