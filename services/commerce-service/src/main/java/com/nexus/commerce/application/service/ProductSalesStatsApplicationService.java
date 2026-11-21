package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.response.ProductSalesStatsResponse;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.ProductSalesStats;
import com.nexus.commerce.domain.repository.OrderItemRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ProductSalesStatsApplicationService {

    public static final int MAX_BATCH_SIZE = 100;

    public static final List<String> INCLUDED_STATUSES = List.of(
            OrderStatus.PAID.name(),
            OrderStatus.CONFIRMED.name(),
            OrderStatus.PROCESSING.name(),
            OrderStatus.SHIPPED.name(),
            OrderStatus.DELIVERED.name()
    );

    private final OrderItemRepository orderItemRepository;

    @Transactional(readOnly = true)
    public List<ProductSalesStatsResponse> getProductSalesStatsBatch(List<UUID> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return List.of();
        }

        Set<UUID> uniqueIds = new LinkedHashSet<>();
        for (UUID id : productIds) {
            if (id != null) {
                uniqueIds.add(id);
            }
        }
        if (uniqueIds.isEmpty()) {
            return List.of();
        }
        if (uniqueIds.size() > MAX_BATCH_SIZE) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Maximum " + MAX_BATCH_SIZE + " productIds allowed per batch request"
            );
        }

        List<ProductSalesStats> rows = orderItemRepository.getSalesStatsByProductIds(uniqueIds, INCLUDED_STATUSES);
        Map<UUID, ProductSalesStats> byProductId = new LinkedHashMap<>();
        if (rows != null) {
            for (ProductSalesStats row : rows) {
                if (row != null && row.productId() != null) {
                    byProductId.put(row.productId(), row);
                }
            }
        }

        List<ProductSalesStatsResponse> result = new ArrayList<>(uniqueIds.size());
        for (UUID pid : uniqueIds) {
            ProductSalesStats stats = byProductId.get(pid);
            result.add(ProductSalesStatsResponse.builder()
                    .productId(pid)
                    .buyerCount(stats != null ? Math.max(0L, stats.buyerCount()) : 0L)
                    .soldQuantity(stats != null ? Math.max(0L, stats.soldQuantity()) : 0L)
                    .build());
        }
        return result;
    }
}
