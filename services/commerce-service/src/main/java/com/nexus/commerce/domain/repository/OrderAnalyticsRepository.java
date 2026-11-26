package com.nexus.commerce.domain.repository;

import com.nexus.commerce.application.dto.response.TopSellerDto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface OrderAnalyticsRepository {

    record SellerOrderItemRow(
            UUID orderId,
            String status,
            String source,
            Instant createdAt,
            BigDecimal subtotal
    ) {
    }

    record AdminOrderSummaryRow(
            BigDecimal totalGmv,
            BigDecimal directSalesGmv,
            BigDecimal auctionGmv,
            BigDecimal escrowLocked,
            long totalOrders,
            long completedOrders,
            long paidBaseOrders,
            long escrowLockedCount
    ) {
        public AdminOrderSummaryRow(
                BigDecimal totalGmv,
                BigDecimal directSalesGmv,
                BigDecimal auctionGmv,
                BigDecimal escrowLocked,
                long totalOrders,
                long completedOrders,
                long paidBaseOrders
        ) {
            this(totalGmv, directSalesGmv, auctionGmv, escrowLocked, totalOrders, completedOrders, paidBaseOrders, 0L);
        }
    }

    record CategoryRevenueRow(
            UUID categoryId,
            String categoryName,
            BigDecimal revenue
    ) {
    }

    List<SellerOrderItemRow> findSellerAnalyticsRows(UUID sellerId, Instant from, Instant to);

    AdminOrderSummaryRow summarizeAdminOrders(Collection<String> excludedStatuses, Collection<String> escrowStatuses);

    List<TopSellerDto> findTopSellers(Collection<String> excludedStatuses, int limit);

    List<CategoryRevenueRow> findRevenueByCategory(Collection<String> excludedStatuses);

    List<UUID> findDistinctProductIdsWithMissingCategory();

    int backfillCategoryByProductId(UUID productId, UUID categoryId, String categoryName);
}
