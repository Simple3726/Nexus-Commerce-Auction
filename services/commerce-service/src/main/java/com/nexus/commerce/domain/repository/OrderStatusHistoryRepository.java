package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.OrderStatusHistory;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface OrderStatusHistoryRepository {

    OrderStatusHistory save(OrderStatusHistory history);

    List<OrderStatusHistory> findByOrderId(UUID orderId);

    default List<OrderStatusHistory> findByOrderIdIn(Collection<UUID> orderIds) {
        if (orderIds == null || orderIds.isEmpty()) {
            return List.of();
        }
        return orderIds.stream()
                .flatMap(id -> findByOrderId(id).stream())
                .toList();
    }
}
