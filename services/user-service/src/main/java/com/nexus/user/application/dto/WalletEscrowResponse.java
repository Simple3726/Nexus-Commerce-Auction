package com.nexus.user.application.dto;

import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Builder
public record WalletEscrowResponse(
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
) {}
