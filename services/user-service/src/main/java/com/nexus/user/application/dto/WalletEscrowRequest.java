package com.nexus.user.application.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;

import java.math.BigDecimal;
import java.util.UUID;

@Builder
public record WalletEscrowRequest(
        @NotNull(message = "userId is required")
        UUID userId,

        @NotBlank(message = "operation is required (DEBIT_BUYER, HOLD_BUYER, RELEASE_HOLD, SETTLE_HOLD, SETTLE_AND_DEBIT_BUYER, CREDIT_SELLER, REFUND_BUYER)")
        String operation,

        @NotNull(message = "amount is required")
        @DecimalMin(value = "1.00", message = "Amount must be greater than 0")
        BigDecimal amount,

        @NotBlank(message = "referenceId is required")
        String referenceId,

        String referenceType,

        String description,

        BigDecimal settleHoldAmount,

        String holdReferenceId
) {
    public WalletEscrowRequest(
            UUID userId,
            String operation,
            BigDecimal amount,
            String referenceId,
            String referenceType,
            String description
    ) {
        this(userId, operation, amount, referenceId, referenceType, description, null, null);
    }

    public WalletEscrowRequest(
            UUID userId,
            String operation,
            BigDecimal amount,
            String referenceId,
            String referenceType,
            String description,
            BigDecimal settleHoldAmount
    ) {
        this(userId, operation, amount, referenceId, referenceType, description, settleHoldAmount, null);
    }
}
