package com.nexus.commerce.application.port.out;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record WalletEscrowResult(
        UUID transactionId,
        UUID walletId,
        UUID userId,
        String walletType,
        String operation,
        String referenceId,
        String referenceType,
        BigDecimal amount,
        BigDecimal balanceBefore,
        BigDecimal balanceAfter,
        BigDecimal holdBalance,
        BigDecimal availableBalance,
        String status,
        boolean idempotentReplay,
        Instant processedAt
) {
    public static WalletEscrowResult success(UUID userId, BigDecimal amount, String refId) {
        return new WalletEscrowResult(
                UUID.randomUUID(),
                UUID.randomUUID(),
                userId,
                "BUYER",
                "DEBIT_BUYER",
                refId,
                "ORDER",
                amount,
                BigDecimal.ZERO,
                amount,
                BigDecimal.ZERO,
                amount,
                "COMPLETED",
                false,
                Instant.now()
        );
    }
}
