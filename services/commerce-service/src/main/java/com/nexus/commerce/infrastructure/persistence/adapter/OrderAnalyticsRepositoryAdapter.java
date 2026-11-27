package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.application.dto.response.TopSellerDto;
import com.nexus.commerce.domain.repository.OrderAnalyticsRepository;
import com.nexus.commerce.infrastructure.persistence.repository.OrderItemSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.OrderSpringDataRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class OrderAnalyticsRepositoryAdapter implements OrderAnalyticsRepository {

    private final OrderSpringDataRepository orderRepository;
    private final OrderItemSpringDataRepository orderItemRepository;

    @Override
    public List<SellerOrderItemRow> findSellerAnalyticsRows(UUID sellerId, Instant from, Instant to) {
        return orderItemRepository.findSellerAnalyticsRows(sellerId, from, to).stream()
                .map(row -> new SellerOrderItemRow(
                        (UUID) row[0],
                        (String) row[1],
                        (String) row[2],
                        (Instant) row[3],
                        toBigDecimal(row[4])
                ))
                .toList();
    }

    @Override
    public AdminOrderSummaryRow summarizeAdminOrders(Collection<String> excludedStatuses, Collection<String> escrowStatuses) {
        List<Object[]> rows = orderRepository.summarizeAdminOrders(excludedStatuses, escrowStatuses);
        if (rows == null || rows.isEmpty()) {
            return new AdminOrderSummaryRow(
                    BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, 0L, 0L, 0L, 0L
            );
        }
        Object[] row = rows.get(0);
        long escrowLockedCount = row.length > 7 ? toLong(row[7]) : 0L;
        return new AdminOrderSummaryRow(
                toBigDecimal(row[0]),
                toBigDecimal(row[1]),
                toBigDecimal(row[2]),
                toBigDecimal(row[3]),
                toLong(row[4]),
                toLong(row[5]),
                toLong(row[6]),
                escrowLockedCount
        );
    }

    @Override
    public List<TopSellerDto> findTopSellers(Collection<String> excludedStatuses, int limit) {
        int safeLimit = Math.max(1, limit);
        return orderItemRepository.findTopSellers(excludedStatuses, PageRequest.of(0, safeLimit)).stream()
                .map(row -> new TopSellerDto(
                        (UUID) row[0],
                        toBigDecimal(row[1]),
                        toLong(row[2])
                ))
                .toList();
    }

    @Override
    public List<CategoryRevenueRow> findRevenueByCategory(Collection<String> excludedStatuses) {
        return orderItemRepository.findRevenueByCategory(excludedStatuses).stream()
                .map(row -> new CategoryRevenueRow(
                        (UUID) row[0],
                        (String) row[1],
                        toBigDecimal(row[2])
                ))
                .toList();
    }

    @Override
    public List<UUID> findDistinctProductIdsWithMissingCategory() {
        return orderItemRepository.findDistinctProductIdsWithMissingCategory();
    }

    @Override
    @Transactional
    public int backfillCategoryByProductId(UUID productId, UUID categoryId, String categoryName) {
        return orderItemRepository.backfillCategoryByProductId(productId, categoryId, categoryName);
    }

    private BigDecimal toBigDecimal(Object val) {
        if (val == null) return BigDecimal.ZERO;
        if (val instanceof BigDecimal bd) return bd;
        if (val instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        return new BigDecimal(val.toString());
    }

    private long toLong(Object val) {
        if (val == null) return 0L;
        if (val instanceof Number n) return n.longValue();
        return Long.parseLong(val.toString());
    }
}
