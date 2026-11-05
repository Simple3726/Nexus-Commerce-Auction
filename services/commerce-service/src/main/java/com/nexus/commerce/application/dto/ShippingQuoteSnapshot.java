package com.nexus.commerce.application.dto;

import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;

@Builder
public record ShippingQuoteSnapshot(
        String quoteId,
        String carrierCode,
        String carrierName,
        String serviceTypeCode,
        String serviceTypeName,
        BigDecimal carrierCost,
        BigDecimal customerShippingFee,
        int estimatedDeliveryDays,
        Instant estimatedDeliveryAt,
        boolean isDefault,
        String destinationAddress,
        Instant quotedAt
) {
}

