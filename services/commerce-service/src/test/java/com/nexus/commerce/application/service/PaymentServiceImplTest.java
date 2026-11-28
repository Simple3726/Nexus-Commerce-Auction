package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.PaymentInitiateRequest;
import com.nexus.commerce.application.dto.PaymentInitiateResponse;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.RefundResult;
import com.nexus.commerce.application.dto.TransactionStatusResult;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.domain.model.Refund;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.commerce.infrastructure.gateway.PaymentGatewayFactory;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PaymentServiceImplTest {

    private InMemoryOrderRepository orderRepository;
    private InMemoryPaymentRepository paymentRepository;
    private PaymentGatewayFactory gatewayFactory;
    private PaymentServiceImpl paymentService;

    private final UUID testUserId = UUID.randomUUID();
    private Order testOrder;

    @BeforeEach
    void setUp() {
        orderRepository = new InMemoryOrderRepository();
        paymentRepository = new InMemoryPaymentRepository();

        PaymentGatewayStrategy stubVnPay = new StubVnPayStrategy();
        gatewayFactory = new PaymentGatewayFactory(List.of(stubVnPay));

        paymentService = new PaymentServiceImpl(orderRepository, paymentRepository, gatewayFactory);

        testOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("NEXUS-ORD-2001")
                .userId(testUserId)
                .status(OrderStatus.PENDING_PAYMENT)
                .totalAmount(new BigDecimal("150000.00"))
                .currency("VND")
                .build();
        orderRepository.save(testOrder);
    }

    @Test
    @DisplayName("initiatePayment: First attempt creates PENDING payment with attemptNo = 1")
    void shouldInitiateFirstPaymentAttempt() {
        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(testOrder.getOrderId())
                .provider(PaymentProvider.VNPAY)
                .build();

        PaymentInitiateResponse response = paymentService.initiatePayment(request, testUserId, "127.0.0.1");

        assertThat(response).isNotNull();
        assertThat(response.getPaymentId()).isNotNull();
        assertThat(response.getOrderId()).isEqualTo(testOrder.getOrderId());
        assertThat(response.getAttemptNo()).isEqualTo(1);
        assertThat(response.getProviderRef()).isEqualTo("NEXUS-ORD-2001_A1");
        assertThat(response.getPaymentUrl()).contains("vnpayment.vn");

        Optional<Payment> saved = paymentRepository.findById(response.getPaymentId());
        assertThat(saved).isPresent();
        assertThat(saved.get().getStatus()).isEqualTo(PaymentStatus.PENDING);
        assertThat(saved.get().getAmount()).isEqualByComparingTo("150000.00");
    }

    @Test
    @DisplayName("initiatePayment: Retrying cancels old PENDING payment and increments attemptNo to 2")
    void shouldCancelPreviousPendingPaymentAndIncrementAttempt() {
        // Lần 1
        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(testOrder.getOrderId())
                .provider(PaymentProvider.VNPAY)
                .build();
        PaymentInitiateResponse response1 = paymentService.initiatePayment(request, testUserId, "127.0.0.1");

        // Lần 2 (Khách bấm thử lại)
        PaymentInitiateResponse response2 = paymentService.initiatePayment(request, testUserId, "127.0.0.1");

        assertThat(response2.getAttemptNo()).isEqualTo(2);
        assertThat(response2.getProviderRef()).isEqualTo("NEXUS-ORD-2001_A2");

        // Bản ghi lần 1 phải bị đổi sang CANCELLED
        Payment payment1 = paymentRepository.findById(response1.getPaymentId()).orElseThrow();
        assertThat(payment1.getStatus()).isEqualTo(PaymentStatus.CANCELLED);

        // Bản ghi lần 2 phải là PENDING
        Payment payment2 = paymentRepository.findById(response2.getPaymentId()).orElseThrow();
        assertThat(payment2.getStatus()).isEqualTo(PaymentStatus.PENDING);
    }

    @Test
    @DisplayName("initiatePayment: Throws COMMERCE_PAYMENT_MAX_ATTEMPTS_EXCEEDED when exceeding 3 attempts")
    void shouldThrowWhenMaxAttemptsExceeded() {
        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(testOrder.getOrderId())
                .provider(PaymentProvider.VNPAY)
                .build();

        // Attempt 1, 2, 3
        paymentService.initiatePayment(request, testUserId, "127.0.0.1");
        paymentService.initiatePayment(request, testUserId, "127.0.0.1");
        paymentService.initiatePayment(request, testUserId, "127.0.0.1");

        // Attempt 4 -> Phải ném lỗi
        assertThatThrownBy(() -> paymentService.initiatePayment(request, testUserId, "127.0.0.1"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COMMERCE_PAYMENT_MAX_ATTEMPTS_EXCEEDED);
    }

    @Test
    @DisplayName("initiatePayment: Throws COMMERCE_ORDER_FORBIDDEN when user does not own order")
    void shouldThrowWhenOwnershipMismatch() {
        UUID unauthorizedUserId = UUID.randomUUID();
        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(testOrder.getOrderId())
                .provider(PaymentProvider.VNPAY)
                .build();

        assertThatThrownBy(() -> paymentService.initiatePayment(request, unauthorizedUserId, "127.0.0.1"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN);
    }

    @Test
    @DisplayName("initiatePayment: Throws COMMERCE_ORDER_ALREADY_PAID when order is already PAID")
    void shouldThrowWhenOrderAlreadyPaid() {
        testOrder.setStatus(OrderStatus.PAID);
        orderRepository.save(testOrder);

        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(testOrder.getOrderId())
                .provider(PaymentProvider.VNPAY)
                .build();

        assertThatThrownBy(() -> paymentService.initiatePayment(request, testUserId, "127.0.0.1"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COMMERCE_ORDER_ALREADY_PAID);
    }

    @Test
    @DisplayName("initiatePayment: Deducts held 10% auction deposit so winner pays remaining balance via VNPay")
    void shouldDeductHeldAuctionDepositWhenInitiatingVnPay() {
        UUID auctionId = UUID.randomUUID();
        Order auctionOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-AUC-9001")
                .userId(testUserId)
                .auctionId(auctionId)
                .source("AUCTION")
                .status(OrderStatus.PENDING_PAYMENT)
                .totalAmount(new BigDecimal("3500000.00"))
                .currency("VND")
                .build();
        orderRepository.save(auctionOrder);

        paymentService.setAuctionDepositClientPort((aId, bId) ->
                (aId.equals(auctionId) && bId.equals(testUserId))
                        ? new BigDecimal("300000.00")
                        : BigDecimal.ZERO
        );

        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(auctionOrder.getOrderId())
                .provider(PaymentProvider.VNPAY)
                .build();

        PaymentInitiateResponse response = paymentService.initiatePayment(request, testUserId, "127.0.0.1");

        Payment saved = paymentRepository.findById(response.getPaymentId()).orElseThrow();
        assertThat(saved.getAmount()).isEqualByComparingTo("3200000.00");
    }

    @Test
    @DisplayName("initiatePayment: Throws COMMERCE_ORDER_PAYMENT_EXPIRED when order paymentDeadlineAt has passed")
    void initiatePayment_whenPastOrderPaymentDeadline_throwsExpired() {
        Order expiredOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("NEXUS-ORD-EXP1")
                .userId(testUserId)
                .source("CART")
                .status(OrderStatus.PENDING_PAYMENT)
                .totalAmount(new BigDecimal("500000.00"))
                .currency("VND")
                .paymentDeadlineAt(Instant.now().minusSeconds(60))
                .build();
        orderRepository.save(expiredOrder);

        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(expiredOrder.getOrderId())
                .provider(PaymentProvider.VNPAY)
                .build();

        assertThatThrownBy(() -> paymentService.initiatePayment(request, testUserId, "127.0.0.1"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.COMMERCE_ORDER_PAYMENT_EXPIRED));
    }

    // --- In-Memory Test Doubles ---
    private static class InMemoryOrderRepository implements OrderRepository {
        private final Map<UUID, Order> store = new HashMap<>();

        @Override
        public Order save(Order order) {
            store.put(order.getOrderId(), order);
            return order;
        }

        @Override
        public Optional<Order> findById(UUID orderId) {
            return Optional.ofNullable(store.get(orderId));
        }

        @Override
        public Optional<Order> findByIdempotencyKey(String idempotencyKey) {
            return store.values().stream().filter(o -> idempotencyKey != null && idempotencyKey.equals(o.getIdempotencyKey())).findFirst();
        }

        @Override
        public Optional<Order> findByCheckoutId(UUID checkoutId) {
            return store.values().stream().filter(o -> checkoutId != null && checkoutId.equals(o.getCheckoutId())).findFirst();
        }

        @Override
        public Optional<Order> findByOrderNumber(String orderNumber) {
            return store.values().stream().filter(o -> o.getOrderNumber().equals(orderNumber)).findFirst();
        }
    }

    private static class InMemoryPaymentRepository implements PaymentRepository {
        private final Map<UUID, Payment> store = new HashMap<>();

        @Override
        public Payment save(Payment payment) {
            store.put(payment.getPaymentId(), payment);
            return payment;
        }

        @Override
        public Optional<Payment> findById(UUID paymentId) {
            return Optional.ofNullable(store.get(paymentId));
        }

        @Override
        public Optional<Payment> findByOrderIdAndAttemptNo(UUID orderId, int attemptNo) {
            return store.values().stream()
                    .filter(p -> p.getOrderId().equals(orderId) && p.getAttemptNo() == attemptNo)
                    .findFirst();
        }

        @Override
        public Optional<Payment> findByProviderAndProviderRef(String provider, String providerRef) {
            return store.values().stream()
                    .filter(p -> p.getProvider().equals(provider) && p.getProviderRef().equals(providerRef))
                    .findFirst();
        }

        @Override
        public Optional<Payment> findLatestByOrderId(UUID orderId) {
            return store.values().stream()
                    .filter(p -> p.getOrderId().equals(orderId))
                    .max((p1, p2) -> Integer.compare(p1.getAttemptNo(), p2.getAttemptNo()));
        }

        @Override
        public List<Payment> findPendingExpired(Instant threshold) {
            return new ArrayList<>();
        }
    }

    private static class StubVnPayStrategy implements PaymentGatewayStrategy {
        @Override
        public PaymentProvider getProvider() {
            return PaymentProvider.VNPAY;
        }

        @Override
        public PaymentSessionResult createPaymentSession(Payment payment, String orderNumber, String clientIp) {
            return PaymentSessionResult.builder()
                    .paymentUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=" + payment.getProviderRef())
                    .provider(PaymentProvider.VNPAY)
                    .providerRef(payment.getProviderRef())
                    .expiresAt(payment.getExpiresAt())
                    .build();
        }

        @Override
        public WebhookVerificationResult verifyWebhook(Map<String, String> queryParams) {
            return null;
        }

        @Override
        public TransactionStatusResult queryTransactionStatus(Payment payment, String orderNumber) {
            return null;
        }

        @Override
        public RefundResult refund(Refund refund, Payment payment, String clientIp) {
            return null;
        }
    }
}

