package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.Order;

import java.util.Optional;
import java.util.UUID;

public interface OrderRepository {

    Order save(Order order);

    Optional<Order> findById(UUID orderId);

    Optional<Order> findByOrderNumber(String orderNumber);

    Optional<Order> findByIdempotencyKey(String idempotencyKey);

    Optional<Order> findByCheckoutId(UUID checkoutId);
}
