package com.nexus.catalog.application.dto.request;

import com.nexus.catalog.domain.model.ProductCondition;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record CreateProductRequest(
    @NotNull(message = "Category ID is required")
    UUID categoryId,

    /**
     * Optional for SELLER (defaults to the JWT subject). Required when an ADMIN creates a
     * product on behalf of a seller. Enforced in ProductController.
     */
    UUID sellerId,

    @NotBlank(message = "Product name is required")
    String name,

    String description,

    @NotNull(message = "Product condition is required")
    ProductCondition condition,

    /**
     * Optional when {@code variants} is provided: defaults to the lowest ACTIVE variant price.
     * Required when the product has no variants. Enforced in ProductServiceImpl.
     */
    @DecimalMin(value = "0.0", inclusive = true, message = "Price must be non-negative")
    BigDecimal displayPrice,

    String currency,

    Boolean isAuctionEnabled,

    List<@NotNull(message = "Category ID cannot be null") UUID> categoryIds,

    List<@Valid ProductImageRequest> images,

    @Size(max = 50, message = "A product may have at most 50 variants")
    List<@NotNull(message = "Variant cannot be null") @Valid CreateProductVariantRequest> variants
) {
    public CreateProductRequest(
            UUID categoryId,
            UUID sellerId,
            String name,
            String description,
            ProductCondition condition,
            BigDecimal displayPrice,
            String currency,
            Boolean isAuctionEnabled
    ) {
        this(categoryId, sellerId, name, description, condition, displayPrice, currency, isAuctionEnabled, null, null, null);
    }

    public CreateProductRequest(
            UUID categoryId,
            UUID sellerId,
            String name,
            String description,
            ProductCondition condition,
            BigDecimal displayPrice,
            String currency,
            Boolean isAuctionEnabled,
            List<UUID> categoryIds
    ) {
        this(categoryId, sellerId, name, description, condition, displayPrice, currency, isAuctionEnabled, categoryIds, null, null);
    }

    public CreateProductRequest(
            UUID categoryId,
            UUID sellerId,
            String name,
            String description,
            ProductCondition condition,
            BigDecimal displayPrice,
            String currency,
            Boolean isAuctionEnabled,
            List<UUID> categoryIds,
            List<ProductImageRequest> images
    ) {
        this(categoryId, sellerId, name, description, condition, displayPrice, currency, isAuctionEnabled, categoryIds, images, null);
    }
}
