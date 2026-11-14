package com.nexus.catalog.application.dto.request;

import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record UpdateProductRequest(
    UUID categoryId,

    @Pattern(regexp = ".*\\S.*", message = "Product name cannot be blank")
    String name,

    String description,

    ProductCondition condition,

    @DecimalMin(value = "0.0", inclusive = true, message = "Price must be non-negative")
    BigDecimal displayPrice,

    String currency,

    Boolean isAuctionEnabled,

    ProductStatus status,

    List<@jakarta.validation.constraints.NotNull(message = "Category ID cannot be null") UUID> addCategoryIds,

    List<@jakarta.validation.constraints.NotNull(message = "Category ID cannot be null") UUID> removeCategoryIds,

    List<@Valid ProductImageRequest> images
) {
    public UpdateProductRequest(
            UUID categoryId,
            String name,
            String description,
            ProductCondition condition,
            BigDecimal displayPrice,
            String currency,
            Boolean isAuctionEnabled,
            ProductStatus status
    ) {
        this(categoryId, name, description, condition, displayPrice, currency, isAuctionEnabled, status, null, null, null);
    }

    public UpdateProductRequest(
            UUID categoryId,
            String name,
            String description,
            ProductCondition condition,
            BigDecimal displayPrice,
            String currency,
            Boolean isAuctionEnabled,
            ProductStatus status,
            List<UUID> addCategoryIds,
            List<UUID> removeCategoryIds
    ) {
        this(categoryId, name, description, condition, displayPrice, currency, isAuctionEnabled, status, addCategoryIds, removeCategoryIds, null);
    }
}
