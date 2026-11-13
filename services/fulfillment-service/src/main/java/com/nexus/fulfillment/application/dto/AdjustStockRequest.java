package com.nexus.fulfillment.application.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record AdjustStockRequest(
        @NotNull(message = "skuId is required")
        UUID skuId,

        @NotNull(message = "newStock is required")
        @Min(value = 0, message = "newStock must be non-negative")
        Integer newStock,

        String reason,
        String notes
) {}
