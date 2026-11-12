package com.nexus.user.application.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;

import java.math.BigDecimal;

@Builder
public record PayOrderFromWalletRequest(
        @NotBlank(message = "orderId is required")
        String orderId,

        @NotNull(message = "amount is required")
        @DecimalMin(value = "1.00", message = "Payment amount must be greater than 0")
        BigDecimal amount,

        String description
) {}
