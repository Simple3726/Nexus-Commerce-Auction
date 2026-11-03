package com.nexus.commerce.application.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.util.List;

public record CartResponse(
        @JsonProperty("items")
        List<CartItemResponse> items,

        @JsonProperty("subtotal")
        BigDecimal subtotal,

        @JsonProperty("currency")
        String currency
) {}
