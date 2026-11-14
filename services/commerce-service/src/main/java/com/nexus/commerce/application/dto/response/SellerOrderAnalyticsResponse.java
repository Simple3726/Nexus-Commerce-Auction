package com.nexus.commerce.application.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record SellerOrderAnalyticsResponse(
        String timeframe,
        String range,
        BigDecimal totalRevenue,
        BigDecimal directRevenue,
        BigDecimal auctionRevenue,
        BigDecimal previousPeriodTotal,
        double growthRate,
        long totalOrders,
        long completedOrders,
        long pendingOrders,
        double completionRate,
        BigDecimal averageOrderValue,
        List<RevenuePointDto> series
) {
}
