package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.infrastructure.persistence.entity.OrderItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.OrderSpringDataRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
@Transactional(readOnly = true)
public class OrderRepositoryAdapter implements OrderRepository {

    private final OrderSpringDataRepository repository;

    public OrderRepositoryAdapter(OrderSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional
    public Order save(Order order) {
        OrderJpaEntity entity = repository.findById(order.getOrderId())
                .orElseGet(OrderJpaEntity::new);

        entity.setOrderId(order.getOrderId());
        entity.setOrderNumber(order.getOrderNumber());
        entity.setIdempotencyKey(order.getIdempotencyKey());
        entity.setSource(order.getSource() != null ? order.getSource() : "CART");
        entity.setCheckoutId(order.getCheckoutId());
        entity.setUserId(order.getUserId());
        entity.setAuctionId(order.getAuctionId());
        entity.setStatus(order.getStatus() != null ? order.getStatus().name() : OrderStatus.PENDING_PAYMENT.name());
        entity.setCurrency(order.getCurrency() != null ? order.getCurrency() : "VND");
        entity.setSubtotal(order.getSubtotal());
        entity.setTaxAmount(order.getTaxAmount());
        entity.setDiscountAmount(order.getDiscountAmount());
        entity.setShippingFee(order.getShippingFee());
        entity.setCarrierCost(order.getCarrierCost());
        entity.setTotalAmount(order.getTotalAmount());
        entity.setShippingAddress(order.getShippingAddress());
        entity.setShippingQuoteId(order.getShippingQuoteId());
        entity.setCarrierCode(order.getCarrierCode());
        entity.setCarrierServiceCode(order.getCarrierServiceCode());
        entity.setTrackingNumber(order.getTrackingNumber());
        entity.setStatusLockedByAdmin(order.isStatusLockedByAdmin());
        entity.setDemoSeed(order.isDemoSeed());
        entity.setEstimatedDeliveryAt(order.getEstimatedDeliveryAt());
        entity.setPaymentDeadlineAt(order.getPaymentDeadlineAt());
        entity.setPaidAt(order.getPaidAt());
        entity.setCancelledAt(order.getCancelledAt());
        entity.setCancelReason(order.getCancelReason());
        entity.setCompletedAt(order.getCompletedAt());
        entity.setVersion(order.getVersion());
        entity.setCreatedAt(order.getCreatedAt() != null ? order.getCreatedAt() : Instant.now());
        entity.setUpdatedAt(order.getUpdatedAt() != null ? order.getUpdatedAt() : Instant.now());

        if (entity.getItems() == null) {
            entity.setItems(new ArrayList<>());
        }

        Map<UUID, OrderItemJpaEntity> existingItemsMap = entity.getItems().stream()
                .collect(Collectors.toMap(OrderItemJpaEntity::getOrderItemId, Function.identity()));

        Set<UUID> domainItemIds = new HashSet<>();
        if (order.getItems() != null) {
            for (OrderItem domainItem : order.getItems()) {
                domainItemIds.add(domainItem.getOrderItemId());
                OrderItemJpaEntity itemEntity = existingItemsMap.get(domainItem.getOrderItemId());
                if (itemEntity == null) {
                    itemEntity = OrderItemJpaEntity.builder()
                            .orderItemId(domainItem.getOrderItemId())
                            .order(entity)
                            .productId(domainItem.getProductId())
                            .skuId(domainItem.getSkuId())
                            .sellerId(domainItem.getSellerId())
                            .categoryId(domainItem.getCategoryId())
                            .categoryName(domainItem.getCategoryName())
                            .productName(domainItem.getProductName())
                            .skuCode(domainItem.getSkuCode())
                            .variantName(domainItem.getVariantName())
                            .productImageUrl(domainItem.getProductImageUrl())
                            .quantity(domainItem.getQuantity())
                            .unitPrice(domainItem.getUnitPrice())
                            .discountAmount(domainItem.getDiscountAmount() != null ? domainItem.getDiscountAmount() : java.math.BigDecimal.ZERO)
                            .subtotal(domainItem.getSubtotal())
                            .createdAt(domainItem.getCreatedAt() != null ? domainItem.getCreatedAt() : Instant.now())
                            .updatedAt(domainItem.getUpdatedAt() != null ? domainItem.getUpdatedAt() : Instant.now())
                            .build();
                    entity.getItems().add(itemEntity);
                } else {
                    itemEntity.setQuantity(domainItem.getQuantity());
                    itemEntity.setUnitPrice(domainItem.getUnitPrice());
                    itemEntity.setDiscountAmount(domainItem.getDiscountAmount());
                    itemEntity.setSubtotal(domainItem.getSubtotal());
                    itemEntity.setProductName(domainItem.getProductName());
                    itemEntity.setCategoryId(domainItem.getCategoryId());
                    itemEntity.setCategoryName(domainItem.getCategoryName());
                    itemEntity.setSkuCode(domainItem.getSkuCode());
                    itemEntity.setVariantName(domainItem.getVariantName());
                    itemEntity.setProductImageUrl(domainItem.getProductImageUrl());
                    itemEntity.setUpdatedAt(domainItem.getUpdatedAt() != null ? domainItem.getUpdatedAt() : Instant.now());
                }
            }
        }

        entity.getItems().removeIf(item -> !domainItemIds.contains(item.getOrderItemId()));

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

    @Override
    public Optional<Order> findByIdempotencyKey(String idempotencyKey) {
        return repository.findByIdempotencyKey(idempotencyKey).map(this::toDomain);
    }

    @Override
    public Optional<Order> findByCheckoutId(UUID checkoutId) {
        return repository.findByCheckoutId(checkoutId).map(this::toDomain);
    }

    @Override
    public Optional<Order> findByAuctionId(UUID auctionId) {
        return repository.findByAuctionId(auctionId).map(this::toDomain);
    }

    @Override
    public List<Order> findByUserId(UUID userId) {
        return repository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findByUserIdAndStatus(UUID userId, OrderStatus status) {
        if (status == null) {
            return findByUserId(userId);
        }
        return repository.findByUserIdAndStatusOrderByCreatedAtDesc(userId, status.name()).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findByUserId(UUID userId, int page, int limit) {
        int safePage = Math.max(0, page - 1);
        int safeLimit = Math.max(1, limit);
        List<UUID> ids = repository.findUserOrderIds(
                userId,
                org.springframework.data.domain.PageRequest.of(safePage, safeLimit)
        );
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByCreatedAtDesc(ids).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findByUserIdAndStatus(UUID userId, OrderStatus status, int page, int limit) {
        if (status == null) {
            return findByUserId(userId, page, limit);
        }
        int safePage = Math.max(0, page - 1);
        int safeLimit = Math.max(1, limit);
        List<UUID> ids = repository.findUserOrderIdsByStatus(
                userId,
                status.name(),
                org.springframework.data.domain.PageRequest.of(safePage, safeLimit)
        );
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByCreatedAtDesc(ids).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findBySellerId(UUID sellerId) {
        return repository.findBySellerIdOrderByCreatedAtDesc(sellerId).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findBySellerIdAndStatus(UUID sellerId, OrderStatus status) {
        if (status == null) {
            return findBySellerId(sellerId);
        }
        return repository.findBySellerIdAndStatusOrderByCreatedAtDesc(sellerId, status.name()).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public boolean supportsNativePagination() {
        return true;
    }

    @Override
    public List<Order> findBySellerId(UUID sellerId, int page, int limit) {
        int safePage = Math.max(0, page - 1);
        int safeLimit = Math.max(1, limit);
        List<UUID> ids = repository.findSellerOrderIds(
                sellerId,
                org.springframework.data.domain.PageRequest.of(safePage, safeLimit)
        );
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByCreatedAtDesc(ids).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findBySellerIdAndStatus(UUID sellerId, OrderStatus status, int page, int limit) {
        if (status == null) {
            return findBySellerId(sellerId, page, limit);
        }
        int safePage = Math.max(0, page - 1);
        int safeLimit = Math.max(1, limit);
        List<UUID> ids = repository.findSellerOrderIdsByStatus(
                sellerId,
                status.name(),
                org.springframework.data.domain.PageRequest.of(safePage, safeLimit)
        );
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByCreatedAtDesc(ids).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findAllOrders() {
        return repository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findAllOrdersByStatus(OrderStatus status) {
        if (status == null) {
            return findAllOrders();
        }
        return repository.findByStatusOrderByCreatedAtDesc(status.name()).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findAllOrders(int page, int limit) {
        int safePage = Math.max(0, page - 1);
        int safeLimit = Math.max(1, limit);
        List<UUID> ids = repository.findAllOrderIds(
                org.springframework.data.domain.PageRequest.of(safePage, safeLimit)
        );
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByCreatedAtDesc(ids).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findAllOrdersByStatus(OrderStatus status, int page, int limit) {
        if (status == null) {
            return findAllOrders(page, limit);
        }
        int safePage = Math.max(0, page - 1);
        int safeLimit = Math.max(1, limit);
        List<UUID> ids = repository.findOrderIdsByStatus(
                status.name(),
                org.springframework.data.domain.PageRequest.of(safePage, safeLimit)
        );
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByCreatedAtDesc(ids).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findRecentOrders(int limit) {
        int safeLimit = Math.max(1, limit);
        List<UUID> ids = repository.findAllOrderIds(
                org.springframework.data.domain.PageRequest.of(0, safeLimit)
        );
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByCreatedAtDesc(ids).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findExpiredPendingCartOrders(Instant now, int limit) {
        int safeLimit = Math.max(1, limit);
        List<UUID> ids = repository.findExpiredPendingCartOrderIds(
                now,
                org.springframework.data.domain.PageRequest.of(0, safeLimit)
        );
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByPaymentDeadlineAtAsc(ids).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<Order> findLegacyExpiredPendingCartOrders(Instant createdBefore, int limit) {
        int safeLimit = Math.max(1, limit);
        List<UUID> ids = repository.findLegacyExpiredPendingCartOrderIds(
                createdBefore,
                org.springframework.data.domain.PageRequest.of(0, safeLimit)
        );
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByCreatedAtAsc(ids).stream()
                .map(this::toDomain)
                .toList();
    }

    private Order toDomain(OrderJpaEntity entity) {
        OrderStatus status = null;
        if (entity.getStatus() != null) {
            try {
                status = OrderStatus.valueOf(entity.getStatus());
            } catch (IllegalArgumentException ignored) {
            }
        }

        List<OrderItem> domainItems = entity.getItems() != null
                ? entity.getItems().stream()
                .map(i -> OrderItem.builder()
                        .orderItemId(i.getOrderItemId())
                        .orderId(entity.getOrderId())
                        .productId(i.getProductId())
                        .skuId(i.getSkuId())
                        .sellerId(i.getSellerId())
                        .categoryId(i.getCategoryId())
                        .categoryName(i.getCategoryName())
                        .productName(i.getProductName())
                        .skuCode(i.getSkuCode())
                        .variantName(i.getVariantName())
                        .productImageUrl(i.getProductImageUrl())
                        .quantity(i.getQuantity())
                        .unitPrice(i.getUnitPrice())
                        .discountAmount(i.getDiscountAmount())
                        .subtotal(i.getSubtotal())
                        .createdAt(i.getCreatedAt())
                        .updatedAt(i.getUpdatedAt())
                        .build())
                .collect(Collectors.toCollection(ArrayList::new))
                : new ArrayList<>();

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
                .carrierCost(entity.getCarrierCost())
                .totalAmount(entity.getTotalAmount())
                .shippingAddress(entity.getShippingAddress())
                .shippingQuoteId(entity.getShippingQuoteId())
                .carrierCode(entity.getCarrierCode())
                .carrierServiceCode(entity.getCarrierServiceCode())
                .trackingNumber(entity.getTrackingNumber())
                .statusLockedByAdmin(entity.isStatusLockedByAdmin())
                .demoSeed(entity.isDemoSeed())
                .estimatedDeliveryAt(entity.getEstimatedDeliveryAt())
                .paymentDeadlineAt(entity.getPaymentDeadlineAt())
                .paidAt(entity.getPaidAt())
                .cancelledAt(entity.getCancelledAt())
                .cancelReason(entity.getCancelReason())
                .completedAt(entity.getCompletedAt())
                .version(entity.getVersion())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .items(domainItems)
                .build();
    }
}
