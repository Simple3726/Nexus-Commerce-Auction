package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.OrderStatusHistory;

import java.util.List;
import java.util.UUID;

public interface OrderStatusHistoryRepository {

    OrderStatusHistory save(OrderStatusHistory history);

    List<OrderStatusHistory> findByOrderId(UUID orderId);
}
