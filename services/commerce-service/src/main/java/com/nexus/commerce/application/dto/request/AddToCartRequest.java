package com.nexus.commerce.application.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record AddToCartRequest(
        @NotNull(message = "Product ID is required")
        @JsonProperty("product_id")
        UUID productId,

        @NotBlank(message = "SKU is required")
        @JsonProperty("sku")
        String sku,

        @NotNull(message = "Quantity is required")
        @Min(value = 1, message = "Quantity must be at least 1")
        @JsonProperty("quantity")
        Integer quantity
) {}
