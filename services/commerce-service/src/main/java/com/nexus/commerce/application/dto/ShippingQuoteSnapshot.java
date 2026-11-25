package com.nexus.commerce.application.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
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
        Instant quotedAt,
        UUID shippingAddressId,
        String addressFingerprint,
        String snapshotSource
) {
}

