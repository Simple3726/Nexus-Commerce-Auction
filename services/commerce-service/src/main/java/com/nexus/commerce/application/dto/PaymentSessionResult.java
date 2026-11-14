package com.nexus.commerce.application.dto;

import com.nexus.commerce.domain.model.PaymentProvider;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentSessionResult {

    private String paymentUrl;
    private PaymentProvider provider;
    private String providerRef;
    private Instant expiresAt;
}
