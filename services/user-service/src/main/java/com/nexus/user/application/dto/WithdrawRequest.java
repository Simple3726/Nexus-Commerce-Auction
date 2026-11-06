package com.nexus.user.application.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;

public record WithdrawRequest(
        @Pattern(regexp = "^(BUYER|SELLER)$", message = "Wallet type must be BUYER or SELLER")
        String walletType,

        @NotNull(message = "Amount must not be null")
        @DecimalMin(value = "50000.00", message = "Minimum withdrawal amount is 50,000 VND")
        BigDecimal amount,

        @NotBlank(message = "Bank code must not be blank")
        String bankCode,

        @NotBlank(message = "Bank account number must not be blank")
        String bankAccountNumber,

        @NotBlank(message = "Bank account holder must not be blank")
        String bankAccountHolder
) {}

