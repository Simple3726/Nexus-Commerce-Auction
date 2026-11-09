package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.nexus.user.infrastructure.persistence.WalletJpaEntity;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record WalletResponse(
        UUID id,
        UUID userId,
        UUID storeId,
        String type,
        String currency,
        BigDecimal balance,
        BigDecimal holdBalance,
        BigDecimal availableBalance,
        String status,
        Instant createdAt,
        Instant updatedAt
) {
    public static WalletResponse fromEntity(WalletJpaEntity entity) {
        if (entity == null) return null;
        BigDecimal bal = entity.getBalance() != null ? entity.getBalance() : BigDecimal.ZERO;
        BigDecimal hold = entity.getHoldBalance() != null ? entity.getHoldBalance() : BigDecimal.ZERO;
        BigDecimal avail = bal.subtract(hold).max(BigDecimal.ZERO);

        return WalletResponse.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .storeId(entity.getStoreId())
                .type(entity.getType())
                .currency(entity.getCurrency())
                .balance(bal)
                .holdBalance(hold)
                .availableBalance(avail)
                .status(entity.getStatus())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}

