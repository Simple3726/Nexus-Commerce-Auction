package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.OrderItem;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderItemRepository {

    OrderItem save(OrderItem orderItem);

    default Optional<OrderItem> findById(UUID orderItemId) {
        return Optional.empty();
    }

    List<OrderItem> findByOrderId(UUID orderId);
}

