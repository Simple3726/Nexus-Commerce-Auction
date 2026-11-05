package com.nexus.commerce.application.dto.response;

import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;

@Builder
public record ShippingOptionResponse(
        String quoteId,
        String carrierCode,
        String carrierName,
        String serviceTypeCode,
        String serviceTypeName,
        BigDecimal customerShippingFee,
        Integer estimatedDeliveryDays,
        Instant estimatedDeliveryAt,
        boolean isDefault
) {
}

