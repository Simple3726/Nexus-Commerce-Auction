package com.nexus.fulfillment.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public record BatchAdjustStockRequest(
        @NotEmpty(message = "items list cannot be empty")
        @Valid
        List<BatchAdjustItemDto> items
) {}
