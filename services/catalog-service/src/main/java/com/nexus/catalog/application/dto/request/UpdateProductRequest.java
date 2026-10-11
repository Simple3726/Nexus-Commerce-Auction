package com.nexus.catalog.application.dto.request;

import com.nexus.catalog.domain.model.ProductCondition;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.util.UUID;

public record UpdateProductRequest(
    UUID categoryId,

    @NotBlank(message = "Product name cannot be blank")
    String name,

    String description,

    ProductCondition condition,

    @DecimalMin(value = "0.0", inclusive = true, message = "Price must be non-negative")
    BigDecimal displayPrice,

    String currency,

    Boolean isAuctionEnabled
) {}
