package com.nexus.commerce.application.dto;

import com.nexus.commerce.domain.model.PaymentProvider;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentInitiateResponse {

    private UUID paymentId;
    private UUID orderId;
    private PaymentProvider provider;
    private String providerRef;
    private String paymentUrl;
    private Instant expiresAt;
    private Integer attemptNo;
}
