package com.nexus.commerce.application.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record AdminOrderAnalyticsResponse(
        BigDecimal totalGmv,
        BigDecimal directSalesGmv,
        BigDecimal auctionGmv,
        BigDecimal escrowLocked,
        long escrowLockedCount,
        long totalOrders,
        long completedOrders,
        double completionRate,
        BigDecimal averageOrderValue,
        List<OrderResponse> recentOrders,
        List<TopSellerDto> topSellers,
        List<CategoryRevenueDto> revenueByCategory
) {
    public AdminOrderAnalyticsResponse(
            BigDecimal totalGmv,
            BigDecimal directSalesGmv,
            BigDecimal auctionGmv,
            BigDecimal escrowLocked,
            long totalOrders,
            long completedOrders,
            double completionRate,
            BigDecimal averageOrderValue,
            List<OrderResponse> recentOrders,
            List<TopSellerDto> topSellers,
            List<CategoryRevenueDto> revenueByCategory
    ) {
        this(
                totalGmv,
                directSalesGmv,
                auctionGmv,
                escrowLocked,
                0L,
                totalOrders,
                completedOrders,
                completionRate,
                averageOrderValue,
                recentOrders,
                topSellers,
                revenueByCategory
        );
    }
}
