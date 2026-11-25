package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.nexus.user.infrastructure.persistence.WalletTransactionJpaEntity;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record WalletTransactionResponse(
        UUID id,
        UUID walletId,
        String referenceId,
        String referenceType,
        BigDecimal amount,
        BigDecimal balanceBefore,
        BigDecimal balanceAfter,
        BigDecimal holdBalanceBefore,
        BigDecimal holdBalanceAfter,
        BigDecimal availableBalanceAfter,
        String direction,
        String status,
        String description,
        Instant createdAt
) {
    public static WalletTransactionResponse fromEntity(WalletTransactionJpaEntity entity) {
        if (entity == null) return null;
        BigDecimal holdAfter = entity.getHoldBalanceAfter();
        BigDecimal availableAfter = entity.getAvailableBalanceAfter();
        if (availableAfter == null && entity.getBalanceAfter() != null) {
            availableAfter = holdAfter != null
                    ? entity.getBalanceAfter().subtract(holdAfter).max(BigDecimal.ZERO)
                    : entity.getBalanceAfter();
        }
        return WalletTransactionResponse.builder()
                .id(entity.getId())
                .walletId(entity.getWalletId())
                .referenceId(entity.getReferenceId())
                .referenceType(entity.getReferenceType())
                .amount(entity.getAmount())
                .balanceBefore(entity.getBalanceBefore())
                .balanceAfter(entity.getBalanceAfter())
                .holdBalanceBefore(entity.getHoldBalanceBefore())
                .holdBalanceAfter(holdAfter)
                .availableBalanceAfter(availableAfter)
                .direction(entity.getDirection())
                .status(entity.getStatus())
                .description(entity.getDescription())
                .createdAt(entity.getCreatedAt())
                .build();
    }
}

