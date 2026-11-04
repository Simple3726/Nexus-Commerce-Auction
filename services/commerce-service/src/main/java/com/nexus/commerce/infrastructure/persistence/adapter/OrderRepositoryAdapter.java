package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.OrderSpringDataRepository;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Component
public class OrderRepositoryAdapter implements OrderRepository {

    private final OrderSpringDataRepository repository;

    public OrderRepositoryAdapter(OrderSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public Order save(Order order) {
        OrderJpaEntity entity = toEntity(order);
        OrderJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<Order> findById(UUID orderId) {
        return repository.findById(orderId).map(this::toDomain);
    }

    @Override
    public Optional<Order> findByIdForUpdate(UUID orderId) {
        return repository.findByIdForUpdate(orderId).map(this::toDomain);
    }

    @Override
    public Optional<Order> findByOrderNumber(String orderNumber) {
        return repository.findByOrderNumber(orderNumber).map(this::toDomain);
    }

    private OrderJpaEntity toEntity(Order domain) {
        return OrderJpaEntity.builder()
                .orderId(domain.getOrderId())
                .orderNumber(domain.getOrderNumber())
                .idempotencyKey(domain.getIdempotencyKey())
                .source(domain.getSource() != null ? domain.getSource() : "CART")
                .checkoutId(domain.getCheckoutId())
                .userId(domain.getUserId())
                .auctionId(domain.getAuctionId())
                .status(domain.getStatus() != null ? domain.getStatus().name() : OrderStatus.PENDING_PAYMENT.name())
                .currency(domain.getCurrency() != null ? domain.getCurrency() : "VND")
                .subtotal(domain.getSubtotal())
                .taxAmount(domain.getTaxAmount())
                .discountAmount(domain.getDiscountAmount())
                .shippingFee(domain.getShippingFee())
                .totalAmount(domain.getTotalAmount())
                .shippingAddress(domain.getShippingAddress())
                .paymentDeadlineAt(domain.getPaymentDeadlineAt())
                .paidAt(domain.getPaidAt())
                .cancelledAt(domain.getCancelledAt())
                .cancelReason(domain.getCancelReason())
                .completedAt(domain.getCompletedAt())
                .version(domain.getVersion())
                .createdAt(domain.getCreatedAt() != null ? domain.getCreatedAt() : Instant.now())
                .updatedAt(domain.getUpdatedAt() != null ? domain.getUpdatedAt() : Instant.now())
                .build();
    }

    private Order toDomain(OrderJpaEntity entity) {
        OrderStatus status = null;
        if (entity.getStatus() != null) {
            try {
                status = OrderStatus.valueOf(entity.getStatus());
            } catch (IllegalArgumentException ignored) {
            }
        }
        return Order.builder()
                .orderId(entity.getOrderId())
                .orderNumber(entity.getOrderNumber())
                .idempotencyKey(entity.getIdempotencyKey())
                .source(entity.getSource())
                .checkoutId(entity.getCheckoutId())
                .userId(entity.getUserId())
                .auctionId(entity.getAuctionId())
                .status(status)
                .currency(entity.getCurrency())
                .subtotal(entity.getSubtotal())
                .taxAmount(entity.getTaxAmount())
                .discountAmount(entity.getDiscountAmount())
                .shippingFee(entity.getShippingFee())
                .totalAmount(entity.getTotalAmount())
                .shippingAddress(entity.getShippingAddress())
                .paymentDeadlineAt(entity.getPaymentDeadlineAt())
                .paidAt(entity.getPaidAt())
                .cancelledAt(entity.getCancelledAt())
                .cancelReason(entity.getCancelReason())
                .completedAt(entity.getCompletedAt())
                .version(entity.getVersion())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
