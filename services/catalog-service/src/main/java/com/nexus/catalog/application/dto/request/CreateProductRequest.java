package com.nexus.catalog.application.dto.request;

import com.nexus.catalog.domain.model.ProductCondition;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.UUID;

public record CreateProductRequest(
    @NotNull(message = "Category ID is required")
    UUID categoryId,

    @NotNull(message = "Seller ID is required")
    UUID sellerId,

    @NotBlank(message = "Product name is required")
    String name,

    String description,

    @NotNull(message = "Product condition is required")
    ProductCondition condition,

    @NotNull(message = "Display price is required")
    @DecimalMin(value = "0.0", inclusive = true, message = "Price must be non-negative")
    BigDecimal displayPrice,

    String currency,

    Boolean isAuctionEnabled
) {}
