package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.repository.OrderItemRepository;
import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.OrderItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.OrderItemSpringDataRepository;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
public class OrderItemRepositoryAdapter implements OrderItemRepository {

    private final OrderItemSpringDataRepository repository;

    public OrderItemRepositoryAdapter(OrderItemSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public OrderItem save(OrderItem orderItem) {
        OrderItemJpaEntity entity = toEntity(orderItem);
        OrderItemJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<OrderItem> findById(UUID orderItemId) {
        if (orderItemId == null) {
            return Optional.empty();
        }
        return repository.findById(orderItemId).map(this::toDomain);
    }

    @Override
    public List<OrderItem> findByOrderId(UUID orderId) {
        return repository.findByOrderId(orderId).stream()
                .map(this::toDomain)
                .toList();
    }

    private OrderItemJpaEntity toEntity(OrderItem domain) {
        Instant now = Instant.now();
        return OrderItemJpaEntity.builder()
                .orderItemId(domain.getOrderItemId() != null ? domain.getOrderItemId() : UUID.randomUUID())
                .order(domain.getOrderId() != null ? OrderJpaEntity.builder().orderId(domain.getOrderId()).build() : null)
                .productId(domain.getProductId())
                .skuId(domain.getSkuId())
                .sellerId(domain.getSellerId())
                .productName(domain.getProductName())
                .skuCode(domain.getSkuCode())
                .variantName(domain.getVariantName())
                .productImageUrl(domain.getProductImageUrl())
                .quantity(domain.getQuantity())
                .unitPrice(domain.getUnitPrice() != null ? domain.getUnitPrice() : BigDecimal.ZERO)
                .discountAmount(domain.getDiscountAmount() != null ? domain.getDiscountAmount() : BigDecimal.ZERO)
                .subtotal(domain.getSubtotal() != null ? domain.getSubtotal() : BigDecimal.ZERO)
                .createdAt(domain.getCreatedAt() != null ? domain.getCreatedAt() : now)
                .updatedAt(domain.getUpdatedAt() != null ? domain.getUpdatedAt() : now)
                .build();
    }

    private OrderItem toDomain(OrderItemJpaEntity entity) {
        return OrderItem.builder()
                .orderItemId(entity.getOrderItemId())
                .orderId(entity.getOrderId())
                .productId(entity.getProductId())
                .skuId(entity.getSkuId())
                .sellerId(entity.getSellerId())
                .productName(entity.getProductName())
                .skuCode(entity.getSkuCode())
                .variantName(entity.getVariantName())
                .productImageUrl(entity.getProductImageUrl())
                .quantity(entity.getQuantity())
                .unitPrice(entity.getUnitPrice())
                .discountAmount(entity.getDiscountAmount())
                .subtotal(entity.getSubtotal())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}

