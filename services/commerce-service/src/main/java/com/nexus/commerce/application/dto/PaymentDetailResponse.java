package com.nexus.commerce.application.dto;

import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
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
public class PaymentDetailResponse {

    private UUID paymentId;
    private UUID orderId;
    private PaymentProvider provider;
    private String providerRef;
    private BigDecimal amount;
    private PaymentStatus status;
    private Integer attemptNo;
    private Instant expiresAt;
    private Instant paidAt;
    private String failureCode;
    private Instant createdAt;

    public static PaymentDetailResponse fromDomain(Payment payment) {
        if (payment == null) {
            return null;
        }
        PaymentProvider providerEnum = null;
        if (payment.getProvider() != null) {
            try {
                providerEnum = PaymentProvider.valueOf(payment.getProvider().toUpperCase());
            } catch (IllegalArgumentException ignored) {
            }
        }
        return PaymentDetailResponse.builder()
                .paymentId(payment.getPaymentId())
                .orderId(payment.getOrderId())
                .provider(providerEnum)
                .providerRef(payment.getProviderRef())
                .amount(payment.getAmount())
                .status(payment.getStatus())
                .attemptNo(payment.getAttemptNo())
                .expiresAt(payment.getExpiresAt())
                .paidAt(payment.getPaidAt())
                .failureCode(payment.getFailureCode())
                .createdAt(payment.getCreatedAt())
                .build();
    }
}