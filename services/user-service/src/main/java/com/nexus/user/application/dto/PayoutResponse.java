package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.nexus.user.infrastructure.persistence.PayoutRequestJpaEntity;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PayoutResponse(
        UUID id,
        UUID walletId,
        UUID userId,
        String walletType,
        BigDecimal amount,
        BigDecimal fee,
        BigDecimal netAmount,
        String bankCode,
        String bankAccountNumber,
        String bankAccountHolder,
        String status,
        String providerPayoutRef,
        String note,
        String rejectionReason,
        UUID processedBy,
        Instant processedAt,
        Instant createdAt,
        Instant updatedAt
) {
    public static PayoutResponse fromEntity(PayoutRequestJpaEntity entity) {
        if (entity == null) return null;
        return PayoutResponse.builder()
                .id(entity.getId())
                .walletId(entity.getWalletId())
                .userId(entity.getUserId())
                .walletType(entity.getWalletType())
                .amount(entity.getAmount())
                .fee(entity.getFee())
                .netAmount(entity.getNetAmount())
                .bankCode(entity.getBankCode())
                .bankAccountNumber(entity.getBankAccountNumber())
                .bankAccountHolder(entity.getBankAccountHolder())
                .status(entity.getStatus())
                .providerPayoutRef(entity.getProviderPayoutRef())
                .note(entity.getNote())
                .rejectionReason(entity.getRejectionReason())
                .processedBy(entity.getProcessedBy())
                .processedAt(entity.getProcessedAt())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}

