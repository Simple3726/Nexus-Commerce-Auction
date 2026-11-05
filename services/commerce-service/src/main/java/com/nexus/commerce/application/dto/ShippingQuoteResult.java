package com.nexus.commerce.application.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record ShippingQuoteResult(
        BigDecimal shippingFee,
        UUID carrierServiceId,
        String carrierServiceCode,
        int estimatedDeliveryDays
) {}

