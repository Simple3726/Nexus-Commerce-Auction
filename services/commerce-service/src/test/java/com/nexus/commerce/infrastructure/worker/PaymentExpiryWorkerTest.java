package com.nexus.commerce.infrastructure.worker;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.domain.repository.OrderItemRepository;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class PaymentExpiryWorkerTest {

    private InMemoryPaymentRepository paymentRepository;
    private InMemoryOrderRepository orderRepository;
    private InMemoryOrderItemRepository orderItemRepository;
    private InMemoryOrderStatusHistoryRepository orderStatusHistoryRepository;
    private InMemoryOutboxEventRepository outboxEventRepository;
    private ObjectMapper objectMapper;

    private PaymentExpiryWorker worker;

    @BeforeEach
    void setUp() {
        paymentRepository = new InMemoryPaymentRepository();
        orderRepository = new InMemoryOrderRepository();
        orderItemRepository = new InMemoryOrderItemRepository();
        orderStatusHistoryRepository = new InMemoryOrderStatusHistoryRepository();
        outboxEventRepository = new InMemoryOutboxEventRepository();
        objectMapper = new ObjectMapper().findAndRegisterModules();

        worker = new PaymentExpiryWorker(
                paymentRepository,
                orderRepository,
                orderItemRepository,
                orderStatusHistoryRepository,
                outboxEventRepository,
                objectMapper,
                true,   // expiryEnabled
                2,      // gracePeriodMinutes
                3       // maxAttempts
        );
    }

    @Test
    @DisplayName("Should do nothing when worker is disabled")
    void expirePendingPayments_whenDisabled_doesNothing() {
        PaymentExpiryWorker disabledWorker = new PaymentExpiryWorker(
                paymentRepository,
                orderRepository,
                orderItemRepository,
                orderStatusHistoryRepository,
                outboxEventRepository,
                objectMapper,
                false, 2, 3
        );

        Payment expiredPayment = createPayment(1, Instant.now().minus(20, ChronoUnit.MINUTES));
        paymentRepository.save(expiredPayment);

        disabledWorker.expirePendingPayments();

        Payment fromDb = paymentRepository.findById(expiredPayment.getPaymentId()).orElseThrow();
        assertThat(fromDb.getStatus()).isEqualTo(PaymentStatus.PENDING);
    }

    @Test
    @DisplayName("Should expire payment and keep order PENDING_PAYMENT if attempt < maxAttempts and within grace period")
    void expirePendingPayments_whenAttemptLessThanMax_doesNotCancelOrder() {
        Order order = createOrder(Instant.now().minus(16, ChronoUnit.MINUTES));
        orderRepository.save(order);

        // Attempt 1 expired 1 minute ago (within 2-minute grace period)
        Payment payment = createPayment(1, Instant.now().minus(1, ChronoUnit.MINUTES));
        payment.setOrderId(order.getOrderId());
        paymentRepository.save(payment);

        worker.expirePendingPayments();

        Payment updatedPayment = paymentRepository.findById(payment.getPaymentId()).orElseThrow();
        assertThat(updatedPayment.getStatus()).isEqualTo(PaymentStatus.EXPIRED);
        assertThat(updatedPayment.getFailureCode()).isEqualTo("EXPIRED");

        Order updatedOrder = orderRepository.findById(order.getOrderId()).orElseThrow();
        assertThat(updatedOrder.getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(outboxEventRepository.events).isEmpty();
    }

    @Test
    @DisplayName("Should NOT cancel order when customer has an active unexpired Attempt 2 even if order.createdAt > 17m")
    void expirePendingPayments_whenNewerActiveAttemptExists_doesNotCancelOrderMidway() {
        // Order created 20 minutes ago
        Order order = createOrder(Instant.now().minus(20, ChronoUnit.MINUTES));
        orderRepository.save(order);

        // Attempt 1 expired 5 minutes ago
        Payment attempt1 = createPayment(1, Instant.now().minus(5, ChronoUnit.MINUTES));
        attempt1.setOrderId(order.getOrderId());
        paymentRepository.save(attempt1);

        // Attempt 2 is currently active (customer is entering OTP, expires in 10 minutes)
        Payment attempt2 = createPayment(2, Instant.now().plus(10, ChronoUnit.MINUTES));
        attempt2.setOrderId(order.getOrderId());
        paymentRepository.save(attempt2);

        worker.expirePendingPayments();

        Payment updatedAttempt1 = paymentRepository.findById(attempt1.getPaymentId()).orElseThrow();
        assertThat(updatedAttempt1.getStatus()).isEqualTo(PaymentStatus.EXPIRED);

        Payment updatedAttempt2 = paymentRepository.findById(attempt2.getPaymentId()).orElseThrow();
        assertThat(updatedAttempt2.getStatus()).isEqualTo(PaymentStatus.PENDING);

        Order updatedOrder = orderRepository.findById(order.getOrderId()).orElseThrow();
        assertThat(updatedOrder.getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(outboxEventRepository.events).isEmpty();
    }

    @Test
    @DisplayName("Should expire payment, cancel order and emit outbox event with items when max attempts reached")
    void expirePendingPayments_whenMaxAttemptsReached_cancelsOrderAndEmitsOutboxWithItems() {
        Order order = createOrder(Instant.now().minus(10, ChronoUnit.MINUTES));
        orderRepository.save(order);

        UUID skuId = UUID.randomUUID();
        OrderItem item = OrderItem.builder()
                .orderItemId(UUID.randomUUID())
                .orderId(order.getOrderId())
                .productId(UUID.randomUUID())
                .skuId(skuId)
                .skuCode("SKU-ROLEX-01")
                .quantity(2)
                .unitPrice(new BigDecimal("125000"))
                .subtotal(new BigDecimal("250000"))
                .build();
        orderItemRepository.save(item);

        Payment payment = createPayment(3, Instant.now().minus(1, ChronoUnit.MINUTES));
        payment.setOrderId(order.getOrderId());
        paymentRepository.save(payment);

        worker.expirePendingPayments();

        Payment updatedPayment = paymentRepository.findById(payment.getPaymentId()).orElseThrow();
        assertThat(updatedPayment.getStatus()).isEqualTo(PaymentStatus.EXPIRED);

        Order updatedOrder = orderRepository.findById(order.getOrderId()).orElseThrow();
        assertThat(updatedOrder.getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(updatedOrder.getCancelledAt()).isNotNull();

        assertThat(orderStatusHistoryRepository.histories).hasSize(1);
        OrderStatusHistory history = orderStatusHistoryRepository.histories.get(0);
        assertThat(history.getOldStatus()).isEqualTo("PENDING_PAYMENT");
        assertThat(history.getNewStatus()).isEqualTo("CANCELLED");
        assertThat(history.getNote()).contains("Exceeded max payment attempts (3)");

        assertThat(outboxEventRepository.events).hasSize(1);
        OutboxEvent outboxEvent = outboxEventRepository.events.get(0);
        assertThat(outboxEvent.getEventType()).isEqualTo("order.cancelled.v1");
        assertThat(outboxEvent.getAggregateId()).isEqualTo(order.getOrderId());
        assertThat(outboxEvent.getPayload()).contains("MAX_ATTEMPTS_EXCEEDED");
        assertThat(outboxEvent.getPayload()).contains(skuId.toString());
        assertThat(outboxEvent.getPayload()).contains("SKU-ROLEX-01");
    }

    @Test
    @DisplayName("Should expire payment and cancel order when latestPayment.expiresAt past grace period window")
    void expirePendingPayments_whenLatestPaymentTimeoutPastGracePeriod_cancelsOrder() {
        Order order = createOrder(Instant.now().minus(20, ChronoUnit.MINUTES));
        orderRepository.save(order);

        // Latest payment expired 5 minutes ago (> 2 minutes grace period)
        Payment payment = createPayment(1, Instant.now().minus(5, ChronoUnit.MINUTES));
        payment.setOrderId(order.getOrderId());
        paymentRepository.save(payment);

        worker.expirePendingPayments();

        Payment updatedPayment = paymentRepository.findById(payment.getPaymentId()).orElseThrow();
        assertThat(updatedPayment.getStatus()).isEqualTo(PaymentStatus.EXPIRED);

        Order updatedOrder = orderRepository.findById(order.getOrderId()).orElseThrow();
        assertThat(updatedOrder.getStatus()).isEqualTo(OrderStatus.CANCELLED);

        assertThat(outboxEventRepository.events).hasSize(1);
        OutboxEvent outboxEvent = outboxEventRepository.events.get(0);
        assertThat(outboxEvent.getEventType()).isEqualTo("order.cancelled.v1");
        assertThat(outboxEvent.getPayload()).contains("PAYMENT_TIMEOUT");
    }

    @Test
    @DisplayName("Should auto-cancel CART order past paymentDeadlineAt even when payment is already EXPIRED or FAILED")
    void expirePendingPayments_whenCartOrderPastPaymentDeadline_cancelsOrderAndEmitsCheckoutId() throws Exception {
        UUID checkoutId = UUID.randomUUID();
        Order order = createOrder(Instant.now().minus(16, ChronoUnit.MINUTES));
        order.setSource("CART");
        order.setCheckoutId(checkoutId);
        order.setPaymentDeadlineAt(Instant.now().minus(1, ChronoUnit.MINUTES));
        orderRepository.save(order);

        Payment expiredAttempt = createPayment(1, Instant.now().minus(2, ChronoUnit.MINUTES));
        expiredAttempt.setOrderId(order.getOrderId());
        expiredAttempt.setStatus(PaymentStatus.FAILED);
        paymentRepository.save(expiredAttempt);

        worker.expirePendingPayments();

        Order updatedOrder = orderRepository.findById(order.getOrderId()).orElseThrow();
        assertThat(updatedOrder.getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(updatedOrder.getCancelReason()).contains("15 minutes");
        assertThat(outboxEventRepository.events).hasSize(1);
        @SuppressWarnings("unchecked")
        Map<String, Object> payload = objectMapper.readValue(outboxEventRepository.events.get(0).getPayload(), Map.class);
        assertThat(payload.get("checkoutId")).isEqualTo(checkoutId.toString());
        assertThat(payload.get("reason")).isEqualTo("PAYMENT_TIMEOUT");
    }

    @Test
    @DisplayName("Should NOT auto-cancel COD CART order (no paymentDeadlineAt and no payment record)")
    void expirePendingPayments_whenCodOrderWithoutPayment_doesNotCancel() {
        Order codOrder = createOrder(Instant.now().minus(3, ChronoUnit.DAYS));
        codOrder.setSource("CART");
        codOrder.setPaymentDeadlineAt(null);
        orderRepository.save(codOrder);

        worker.expirePendingPayments();

        Order fromDb = orderRepository.findById(codOrder.getOrderId()).orElseThrow();
        assertThat(fromDb.getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(outboxEventRepository.events).isEmpty();
    }

    @Test
    @DisplayName("Should auto-cancel legacy hanging CART order (no paymentDeadlineAt, has Payment, created > 15m ago)")
    void expirePendingPayments_whenLegacyHangingCartOrder_cancelsOrder() {
        Order legacyOrder = createOrder(Instant.now().minus(20, ChronoUnit.MINUTES));
        legacyOrder.setSource("CART");
        legacyOrder.setCheckoutId(UUID.randomUUID());
        legacyOrder.setPaymentDeadlineAt(null);
        orderRepository.save(legacyOrder);

        Payment oldPayment = createPayment(1, Instant.now().minus(5, ChronoUnit.MINUTES));
        oldPayment.setOrderId(legacyOrder.getOrderId());
        oldPayment.setStatus(PaymentStatus.EXPIRED);
        paymentRepository.save(oldPayment);

        worker.expirePendingPayments();

        Order fromDb = orderRepository.findById(legacyOrder.getOrderId()).orElseThrow();
        assertThat(fromDb.getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(outboxEventRepository.events).hasSize(1);
    }

    private Order createOrder(Instant createdAt) {
        return Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-" + System.currentTimeMillis())
                .userId(UUID.randomUUID())
                .status(OrderStatus.PENDING_PAYMENT)
                .totalAmount(new BigDecimal("250000"))
                .currency("VND")
                .createdAt(createdAt)
                .updatedAt(createdAt)
                .build();
    }

    private Payment createPayment(int attemptNo, Instant expiresAt) {
        return Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(UUID.randomUUID())
                .attemptNo(attemptNo)
                .provider("VNPAY")
                .providerRef("REF_" + UUID.randomUUID())
                .amount(new BigDecimal("250000"))
                .currency("VND")
                .status(PaymentStatus.PENDING)
                .expiresAt(expiresAt)
                .createdAt(expiresAt.minus(15, ChronoUnit.MINUTES))
                .updatedAt(expiresAt.minus(15, ChronoUnit.MINUTES))
                .build();
    }

    private static class InMemoryPaymentRepository implements PaymentRepository {
        private final Map<UUID, Payment> storage = new HashMap<>();

        @Override
        public Payment save(Payment payment) {
            storage.put(payment.getPaymentId(), payment);
            return payment;
        }

        @Override
        public Optional<Payment> findById(UUID paymentId) {
            return Optional.ofNullable(storage.get(paymentId));
        }

        @Override
        public Optional<Payment> findByOrderIdAndAttemptNo(UUID orderId, int attemptNo) {
            return storage.values().stream()
                    .filter(p -> orderId.equals(p.getOrderId()) && p.getAttemptNo() == attemptNo)
                    .findFirst();
        }

        @Override
        public Optional<Payment> findByProviderAndProviderRef(String provider, String providerRef) {
            return storage.values().stream()
                    .filter(p -> provider.equals(p.getProvider()) && providerRef.equals(p.getProviderRef()))
                    .findFirst();
        }

        @Override
        public Optional<Payment> findLatestByOrderId(UUID orderId) {
            return storage.values().stream()
                    .filter(p -> orderId.equals(p.getOrderId()))
                    .max((a, b) -> Integer.compare(a.getAttemptNo(), b.getAttemptNo()));
        }

        @Override
        public List<Payment> findAllByOrderId(UUID orderId) {
            return storage.values().stream()
                    .filter(p -> orderId.equals(p.getOrderId()))
                    .toList();
        }

        @Override
        public List<Payment> findPendingExpired(Instant threshold) {
            return storage.values().stream()
                    .filter(p -> p.getStatus() == PaymentStatus.PENDING && p.getExpiresAt() != null && p.getExpiresAt().isBefore(threshold))
                    .toList();
        }
    }

    private class InMemoryOrderRepository implements OrderRepository {
        private final Map<UUID, Order> storage = new HashMap<>();

        @Override
        public Order save(Order order) {
            storage.put(order.getOrderId(), order);
            return order;
        }

        @Override
        public Optional<Order> findById(UUID orderId) {
            return Optional.ofNullable(storage.get(orderId));
        }

        @Override
        public Optional<Order> findByIdempotencyKey(String idempotencyKey) {
            return storage.values().stream().filter(o -> idempotencyKey != null && idempotencyKey.equals(o.getIdempotencyKey())).findFirst();
        }

        @Override
        public Optional<Order> findByCheckoutId(UUID checkoutId) {
            return storage.values().stream().filter(o -> checkoutId != null && checkoutId.equals(o.getCheckoutId())).findFirst();
        }

        @Override
        public Optional<Order> findByOrderNumber(String orderNumber) {
            return storage.values().stream()
                    .filter(o -> orderNumber.equals(o.getOrderNumber()))
                    .findFirst();
        }

        @Override
        public List<Order> findExpiredPendingCartOrders(Instant now, int limit) {
            return storage.values().stream()
                    .filter(o -> o.getStatus() == OrderStatus.PENDING_PAYMENT
                            && "CART".equals(o.getSource())
                            && o.getPaymentDeadlineAt() != null
                            && !o.getPaymentDeadlineAt().isAfter(now))
                    .limit(limit)
                    .toList();
        }

        @Override
        public List<Order> findLegacyExpiredPendingCartOrders(Instant createdBefore, int limit) {
            return storage.values().stream()
                    .filter(o -> o.getStatus() == OrderStatus.PENDING_PAYMENT
                            && "CART".equals(o.getSource())
                            && o.getPaymentDeadlineAt() == null
                            && o.getCreatedAt() != null
                            && !o.getCreatedAt().isAfter(createdBefore)
                            && !paymentRepository.findAllByOrderId(o.getOrderId()).isEmpty())
                    .limit(limit)
                    .toList();
        }
    }

    private static class InMemoryOrderItemRepository implements OrderItemRepository {
        private final List<OrderItem> items = new ArrayList<>();

        @Override
        public OrderItem save(OrderItem orderItem) {
            items.add(orderItem);
            return orderItem;
        }

        @Override
        public List<OrderItem> findByOrderId(UUID orderId) {
            return items.stream().filter(i -> orderId.equals(i.getOrderId())).toList();
        }
    }

    private static class InMemoryOrderStatusHistoryRepository implements OrderStatusHistoryRepository {
        final List<OrderStatusHistory> histories = new ArrayList<>();

        @Override
        public OrderStatusHistory save(OrderStatusHistory history) {
            histories.add(history);
            return history;
        }

        @Override
        public List<OrderStatusHistory> findByOrderId(UUID orderId) {
            return histories.stream().filter(h -> orderId.equals(h.getOrderId())).toList();
        }
    }

    private static class InMemoryOutboxEventRepository implements OutboxEventRepository {
        final List<OutboxEvent> events = new ArrayList<>();

        @Override
        public OutboxEvent save(OutboxEvent outboxEvent) {
            events.removeIf(e -> e.getId().equals(outboxEvent.getId()));
            events.add(outboxEvent);
            return outboxEvent;
        }

        @Override
        public Optional<OutboxEvent> findById(UUID id) {
            return events.stream().filter(e -> id.equals(e.getId())).findFirst();
        }

        @Override
        public List<OutboxEvent> findPendingEvents(int limit) {
            return events.stream().filter(e -> e.getPublishedAt() == null).limit(limit).toList();
        }
    }
}
