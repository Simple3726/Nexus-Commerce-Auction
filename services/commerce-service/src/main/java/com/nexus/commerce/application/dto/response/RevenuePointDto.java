package com.nexus.commerce.application.dto.response;

import java.math.BigDecimal;

public record RevenuePointDto(
        String date,
        String label,
        String dayLabel,
        BigDecimal revenue,
        long orders,
        BigDecimal directRevenue,
        BigDecimal auctionRevenue,
        BigDecimal previousRevenue
) {
}
