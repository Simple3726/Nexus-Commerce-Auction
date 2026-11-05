package com.nexus.user.application.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;

public record TopUpRequest(
        @NotNull(message = "Amount must not be null")
        @DecimalMin(value = "10000.00", message = "Minimum top-up amount is 10,000 VND")
        BigDecimal amount,

        @Pattern(regexp = "^(BUYER|SELLER)$", message = "Wallet type must be BUYER or SELLER")
        String walletType,

        String bankCode
) {}

