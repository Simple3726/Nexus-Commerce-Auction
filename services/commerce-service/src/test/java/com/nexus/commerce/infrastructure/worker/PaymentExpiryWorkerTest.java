package com.nexus.commerce.infrastructure.worker;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentStatus;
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
    private InMemoryOrderStatusHistoryRepository orderStatusHistoryRepository;
    private InMemoryOutboxEventRepository outboxEventRepository;
    private ObjectMapper objectMapper;

    private PaymentExpiryWorker worker;

    @BeforeEach
    void setUp() {
        paymentRepository = new InMemoryPaymentRepository();
        orderRepository = new InMemoryOrderRepository();
        orderStatusHistoryRepository = new InMemoryOrderStatusHistoryRepository();
        outboxEventRepository = new InMemoryOutboxEventRepository();
        objectMapper = new ObjectMapper().findAndRegisterModules();

        worker = new PaymentExpiryWorker(
                paymentRepository,
                orderRepository,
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
    @DisplayName("Should expire payment and keep order PENDING_PAYMENT if attempt < maxAttempts")
    void expirePendingPayments_whenAttemptLessThanMax_doesNotCancelOrder() {
        Order order = createOrder(Instant.now().minus(5, ChronoUnit.MINUTES));
        orderRepository.save(order);

        Payment payment = createPayment(1, Instant.now().minus(16, ChronoUnit.MINUTES));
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
    @DisplayName("Should expire payment, cancel order and emit outbox event when max attempts reached")
    void expirePendingPayments_whenMaxAttemptsReached_cancelsOrderAndEmitsOutbox() {
        Order order = createOrder(Instant.now().minus(10, ChronoUnit.MINUTES));
        orderRepository.save(order);

        Payment payment = createPayment(3, Instant.now().minus(16, ChronoUnit.MINUTES));
        payment.setOrderId(order.getOrderId());
        paymentRepository.save(payment);

        worker.expirePendingPayments();

        Payment updatedPayment = paymentRepository.findById(payment.getPaymentId()).orElseThrow();
        assertThat(updatedPayment.getStatus()).isEqualTo(PaymentStatus.EXPIRED);

        Order updatedOrder = orderRepository.findById(order.getOrderId()).orElseThrow();
        assertThat(updatedOrder.getStatus()).isEqualTo(OrderStatus.CANCELLED);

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
    }

    @Test
    @DisplayName("Should expire payment and cancel order when order creation past grace period window (17m)")
    void expirePendingPayments_whenOrderTimeoutPastGracePeriod_cancelsOrder() {
        Order order = createOrder(Instant.now().minus(18, ChronoUnit.MINUTES));
        orderRepository.save(order);

        Payment payment = createPayment(1, Instant.now().minus(16, ChronoUnit.MINUTES));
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
        public List<Payment> findPendingExpired(Instant threshold) {
            return storage.values().stream()
                    .filter(p -> p.getStatus() == PaymentStatus.PENDING && p.getExpiresAt() != null && p.getExpiresAt().isBefore(threshold))
                    .toList();
        }
    }

    private static class InMemoryOrderRepository implements OrderRepository {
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
        public Optional<Order> findByOrderNumber(String orderNumber) {
            return storage.values().stream()
                    .filter(o -> orderNumber.equals(o.getOrderNumber()))
                    .findFirst();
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
