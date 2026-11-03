package com.nexus.commerce.application.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

public record AddToCartResponse(
        @JsonProperty("cart_count")
        int cartCount
) {}
