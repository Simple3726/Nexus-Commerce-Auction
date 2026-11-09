package com.nexus.user.application.dto;

import lombok.Builder;

import java.math.BigDecimal;

@Builder
public record TopUpInitiateResponse(
        String paymentUrl,
        String txnRef,
        BigDecimal amount,
        String walletType
) {}

