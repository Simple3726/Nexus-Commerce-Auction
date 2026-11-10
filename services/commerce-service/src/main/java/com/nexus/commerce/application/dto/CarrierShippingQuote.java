package com.nexus.commerce.application.dto;

import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;

@Builder
public record CarrierShippingQuote(
        String quoteId,
        String carrierCode,
        String carrierName,
        String serviceTypeCode,
        String serviceTypeName,
        BigDecimal carrierCost,
        int estimatedDeliveryDays,
        Instant estimatedDeliveryAt
) {
}

