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
public class Payment {

    private UUID paymentId;
    private UUID orderId;
    private String provider;
    private String method;
    @Builder.Default
    private int attemptNo = 1;
    @Builder.Default
    private PaymentStatus status = PaymentStatus.PENDING;
    private BigDecimal amount;
    @Builder.Default
    private String currency = "VND";
    private String providerRef;
    private String idempotencyKey;
    private Instant expiresAt;
    private Instant paidAt;
    private String failureCode;
    private String failureReason;
    private String reconciliationStatus;
    private Instant createdAt;
    private Instant updatedAt;

    public boolean isExpired() {
        return expiresAt != null && expiresAt.isBefore(Instant.now()) && status == PaymentStatus.PENDING;
    }

    public boolean isPending() {
        return status == PaymentStatus.PENDING;
    }

    public boolean isSucceeded() {
        return status == PaymentStatus.SUCCEEDED;
    }
}
