package com.nexus.commerce.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Refund {

    private UUID refundId;
    private UUID paymentId;
    private UUID orderId;
    private BigDecimal amount;
    @Builder.Default
    private String currency = "VND";
    private String reason;
    @Builder.Default
    private String status = "PENDING";
    private String providerRef;
    private String idempotencyKey;
    private UUID requestedBy;
    private Instant completedAt;
    private Instant createdAt;
    private Instant updatedAt;
}
