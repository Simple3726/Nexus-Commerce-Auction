package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.infrastructure.persistence.entity.OrderItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.OrderSpringDataRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderRepositoryAdapterTest {

    @Mock
    private OrderSpringDataRepository repository;

    @InjectMocks
    private OrderRepositoryAdapter adapter;

    private UUID orderId;
    private UUID checkoutId;
    private UUID userId;

    @BeforeEach
    void setUp() {
        orderId = UUID.randomUUID();
        checkoutId = UUID.randomUUID();
        userId = UUID.randomUUID();
    }

    @Test
    @DisplayName("save should persist Order and map OrderItem entities bidirectionally")
    void save_shouldPersistOrderAndItems() {
        OrderItem item = OrderItem.builder()
                .orderItemId(UUID.randomUUID())
                .orderId(orderId)
                .productId(UUID.randomUUID())
                .skuId(UUID.randomUUID())
                .sellerId(UUID.randomUUID())
                .productName("Sample Watch")
                .skuCode("SW-01")
                .variantName("Silver Edition")
                .productImageUrl("https://image.url/sw.png")
                .quantity(2)
                .unitPrice(BigDecimal.valueOf(150000))
                .discountAmount(BigDecimal.ZERO)
                .subtotal(BigDecimal.valueOf(300000))
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        Order domainOrder = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-20261103-0001")
                .idempotencyKey("idemp-order-1")
                .source("CART")
                .checkoutId(checkoutId)
                .userId(userId)
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(300000))
                .totalAmount(BigDecimal.valueOf(300000))
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .items(List.of(item))
                .build();

        when(repository.findById(orderId)).thenReturn(Optional.empty());
        when(repository.save(any(OrderJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Order saved = adapter.save(domainOrder);

        assertThat(saved).isNotNull();
        assertThat(saved.getOrderId()).isEqualTo(orderId);
        assertThat(saved.getOrderNumber()).isEqualTo("ORD-20261103-0001");
        assertThat(saved.getItems()).hasSize(1);
        assertThat(saved.getItems().get(0).getProductName()).isEqualTo("Sample Watch");

        ArgumentCaptor<OrderJpaEntity> captor = ArgumentCaptor.forClass(OrderJpaEntity.class);
        verify(repository).save(captor.capture());
        OrderJpaEntity captured = captor.getValue();
        assertThat(captured.getOrderId()).isEqualTo(orderId);
        assertThat(captured.getItems()).hasSize(1);
        assertThat(captured.getItems().get(0).getOrder()).isEqualTo(captured);
    }

    @Test
    @DisplayName("findByIdempotencyKey should return mapped domain Order")
    void findByIdempotencyKey_shouldWork() {
        OrderJpaEntity entity = OrderJpaEntity.builder()
                .orderId(orderId)
                .orderNumber("ORD-123")
                .idempotencyKey("idemp-xyz")
                .source("CART")
                .checkoutId(checkoutId)
                .userId(userId)
                .status(OrderStatus.CONFIRMED.name())
                .currency("VND")
                .subtotal(BigDecimal.valueOf(100000))
                .totalAmount(BigDecimal.valueOf(100000))
                .items(new ArrayList<>())
                .build();

        when(repository.findByIdempotencyKey("idemp-xyz")).thenReturn(Optional.of(entity));

        Optional<Order> result = adapter.findByIdempotencyKey("idemp-xyz");

        assertThat(result).isPresent();
        assertThat(result.get().getOrderNumber()).isEqualTo("ORD-123");
        assertThat(result.get().getStatus()).isEqualTo(OrderStatus.CONFIRMED);
    }

    @Test
    @DisplayName("findByCheckoutId should return mapped domain Order")
    void findByCheckoutId_shouldWork() {
        OrderJpaEntity entity = OrderJpaEntity.builder()
                .orderId(orderId)
                .orderNumber("ORD-456")
                .idempotencyKey("idemp-chk")
                .source("CART")
                .checkoutId(checkoutId)
                .userId(userId)
                .status(OrderStatus.PAID.name())
                .currency("VND")
                .subtotal(BigDecimal.valueOf(50000))
                .totalAmount(BigDecimal.valueOf(50000))
                .items(new ArrayList<>())
                .build();

        when(repository.findByCheckoutId(checkoutId)).thenReturn(Optional.of(entity));

        Optional<Order> result = adapter.findByCheckoutId(checkoutId);

        assertThat(result).isPresent();
        assertThat(result.get().getOrderNumber()).isEqualTo("ORD-456");
        assertThat(result.get().getStatus()).isEqualTo(OrderStatus.PAID);
    }

    @Test
    @DisplayName("save should persist and map shippingQuoteId, carrierCode, carrierServiceCode, carrierCost, and estimatedDeliveryAt")
    void save_shouldPersistShippingSnapshotFields() {
        Instant eta = Instant.now().plusSeconds(86400 * 3);
        Order domainOrder = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-20261104-SHIP")
                .idempotencyKey("idemp-ship-order")
                .source("CART")
                .checkoutId(checkoutId)
                .userId(userId)
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(500000))
                .shippingFee(BigDecimal.valueOf(30000))
                .carrierCost(BigDecimal.valueOf(30000))
                .shippingQuoteId("QUOTE-ORD-999")
                .carrierCode("GHN")
                .carrierServiceCode("EXPRESS")
                .estimatedDeliveryAt(eta)
                .totalAmount(BigDecimal.valueOf(530000))
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .items(new ArrayList<>())
                .build();

        when(repository.findById(orderId)).thenReturn(Optional.empty());
        when(repository.save(any(OrderJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Order saved = adapter.save(domainOrder);

        assertThat(saved).isNotNull();
        assertThat(saved.getShippingQuoteId()).isEqualTo("QUOTE-ORD-999");
        assertThat(saved.getCarrierCode()).isEqualTo("GHN");
        assertThat(saved.getCarrierServiceCode()).isEqualTo("EXPRESS");
        assertThat(saved.getCarrierCost()).isEqualByComparingTo(BigDecimal.valueOf(30000));
        assertThat(saved.getEstimatedDeliveryAt()).isEqualTo(eta);
    }

    @Test
    @DisplayName("findByUserId with page and limit should use 2-step ID pagination to avoid HHH90003004")
    void findByUserId_withPagination_shouldUseTwoStepQuery() {
        OrderJpaEntity entity = OrderJpaEntity.builder()
                .orderId(orderId)
                .orderNumber("ORD-BUYER-1")
                .idempotencyKey("idemp-b1")
                .source("CART")
                .checkoutId(checkoutId)
                .userId(userId)
                .status(OrderStatus.PAID.name())
                .currency("VND")
                .subtotal(BigDecimal.valueOf(120000))
                .totalAmount(BigDecimal.valueOf(120000))
                .items(new ArrayList<>())
                .build();

        when(repository.findUserOrderIds(eq(userId), any())).thenReturn(List.of(orderId));
        when(repository.findByOrderIdInOrderByCreatedAtDesc(List.of(orderId))).thenReturn(List.of(entity));

        List<Order> orders = adapter.findByUserId(userId, 1, 20);

        assertThat(orders).hasSize(1);
        assertThat(orders.get(0).getOrderId()).isEqualTo(orderId);
        verify(repository).findUserOrderIds(eq(userId), any());
        verify(repository).findByOrderIdInOrderByCreatedAtDesc(List.of(orderId));
    }

    @Test
    @DisplayName("findRecentOrders and findExpiredPendingCartOrders should use 2-step ID pagination and short-circuit on empty IDs")
    void twoStepPagination_shouldShortCircuitWhenNoIdsFound() {
        Instant now = Instant.now();
        when(repository.findAllOrderIds(any())).thenReturn(List.of());
        when(repository.findExpiredPendingCartOrderIds(eq(now), any())).thenReturn(List.of(orderId));
        when(repository.findLegacyExpiredPendingCartOrderIds(eq(now), any())).thenReturn(List.of());

        OrderJpaEntity expiredEntity = OrderJpaEntity.builder()
                .orderId(orderId)
                .orderNumber("ORD-EXP-1")
                .idempotencyKey("idemp-exp-1")
                .source("CART")
                .userId(userId)
                .status(OrderStatus.PENDING_PAYMENT.name())
                .currency("VND")
                .subtotal(BigDecimal.valueOf(50000))
                .totalAmount(BigDecimal.valueOf(50000))
                .items(new ArrayList<>())
                .build();
        when(repository.findByOrderIdInOrderByPaymentDeadlineAtAsc(List.of(orderId))).thenReturn(List.of(expiredEntity));

        assertThat(adapter.findRecentOrders(10)).isEmpty();
        assertThat(adapter.findExpiredPendingCartOrders(now, 50)).hasSize(1);
        assertThat(adapter.findLegacyExpiredPendingCartOrders(now, 50)).isEmpty();

        verify(repository, never()).findByOrderIdInOrderByCreatedAtDesc(any());
        verify(repository).findByOrderIdInOrderByPaymentDeadlineAtAsc(List.of(orderId));
        verify(repository, never()).findByOrderIdInOrderByCreatedAtAsc(any());
    }
}

