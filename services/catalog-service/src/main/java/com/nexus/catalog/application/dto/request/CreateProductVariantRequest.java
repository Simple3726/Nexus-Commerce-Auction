package com.nexus.catalog.application.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Variant creation payload, used both inside {@code POST /api/v1/products} (variants[])
 * and by {@code POST /api/v1/products/{productId}/variants}.
 *
 * <p>{@code initialStock} is NOT persisted by catalog-service. It is forwarded to
 * fulfillment-service through the {@code catalog.product_variant_created.v1} outbox event,
 * which owns the live inventory.</p>
 */
public record CreateProductVariantRequest(
    @NotBlank(message = "SKU is required")
    @Size(max = 100, message = "SKU must be at most 100 characters")
    String sku,

    @NotBlank(message = "Variant name is required")
    @Size(max = 255, message = "Variant name must be at most 255 characters")
    @JsonAlias("variant_name")
    String variantName,

    @NotNull(message = "Variant price is required")
    @DecimalMin(value = "0.0", inclusive = true, message = "Variant price must be non-negative")
    BigDecimal price,

    @Pattern(regexp = "ACTIVE|INACTIVE", message = "Variant status must be ACTIVE or INACTIVE")
    String status,

    @Min(value = 0, message = "Initial stock must be non-negative")
    @JsonAlias({"initial_stock", "stock"})
    Integer initialStock,

    /** Optional target warehouse; fulfillment-service falls back to its default warehouse. */
    @JsonAlias("warehouse_id")
    UUID warehouseId,

    List<@Valid VariantAttributeRequest> attributes
) {
}

