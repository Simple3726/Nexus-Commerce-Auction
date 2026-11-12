package com.nexus.fulfillment.application.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record BatchAdjustItemDto(
        @NotNull(message = "skuId is required")
        UUID skuId,

        @NotNull(message = "delta is required")
        Integer delta,

        String reason
) {}
