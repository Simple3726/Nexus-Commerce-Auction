package com.nexus.commerce.application.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record UpdateCartItemRequest(
        @NotNull(message = "Quantity is required")
        @Min(value = 1, message = "Quantity must be at least 1. To remove item, please use the DELETE endpoint.")
        @JsonProperty("quantity")
        Integer quantity
) {}
