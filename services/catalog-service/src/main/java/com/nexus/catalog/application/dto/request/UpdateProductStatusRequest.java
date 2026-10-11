package com.nexus.catalog.application.dto.request;

import com.nexus.catalog.domain.model.ProductStatus;
import jakarta.validation.constraints.NotNull;

public record UpdateProductStatusRequest(
    @NotNull(message = "Status cannot be null")
    ProductStatus status
) {}
