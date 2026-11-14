package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderRepository {

    Order save(Order order);

    Optional<Order> findById(UUID orderId);

    default Optional<Order> findByIdForUpdate(UUID orderId) {
        return findById(orderId);
    }

    Optional<Order> findByOrderNumber(String orderNumber);

    Optional<Order> findByIdempotencyKey(String idempotencyKey);

    Optional<Order> findByCheckoutId(UUID checkoutId);

    default Optional<Order> findByAuctionId(UUID auctionId) {
        return Optional.empty();
    }

    default List<Order> findByUserId(UUID userId) {
        return List.of();
    }

    default List<Order> findByUserIdAndStatus(UUID userId, OrderStatus status) {
        return List.of();
    }

    default List<Order> findBySellerId(UUID sellerId) {
        return List.of();
    }

    default List<Order> findBySellerIdAndStatus(UUID sellerId, OrderStatus status) {
        return List.of();
    }

    default List<Order> findAllOrders() {
        return List.of();
    }

    default List<Order> findAllOrdersByStatus(OrderStatus status) {
        return List.of();
    }

    default List<Order> findRecentOrders(int limit) {
        return List.of();
    }
}