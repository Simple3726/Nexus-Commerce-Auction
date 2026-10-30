package com.nexus.catalog.application.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

/**
 * Partial update of a variant. Null fields are left unchanged. When {@code attributes} is
 * provided it fully replaces the current attribute set. Stock is intentionally not
 * updatable here: inventory changes belong to fulfillment-service.
 */
public record UpdateProductVariantRequest(
    @Size(min = 1, max = 255, message = "Variant name must be between 1 and 255 characters")
    @JsonAlias("variant_name")
    String variantName,

    @DecimalMin(value = "0.0", inclusive = true, message = "Variant price must be non-negative")
    BigDecimal price,

    @Pattern(regexp = "ACTIVE|INACTIVE", message = "Variant status must be ACTIVE or INACTIVE")
    String status,

    List<@Valid VariantAttributeRequest> attributes
) {
}

