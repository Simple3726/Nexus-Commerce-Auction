package com.nexus.commerce.application.dto.response;

import java.math.BigDecimal;
import java.util.UUID;

public record TopSellerDto(
        UUID sellerId,
        BigDecimal revenue,
        long orders
) {
}
