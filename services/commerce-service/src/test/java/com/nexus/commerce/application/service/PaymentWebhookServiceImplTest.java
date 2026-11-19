package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.PaymentReturnResponse;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.RefundResult;
import com.nexus.commerce.application.dto.TransactionStatusResult;
import com.nexus.commerce.application.dto.VnPayIpnResponse;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.model.Invoice;
import com.nexus.commerce.domain.model.InvoiceStatus;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentCallback;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.domain.model.Refund;
import com.nexus.commerce.domain.repository.InvoiceRepository;
import com.nexus.commerce.domain.repository.OrderItemRepository;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import com.nexus.commerce.domain.repository.PaymentCallbackRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.commerce.domain.repository.RefundRepository;
import com.nexus.commerce.infrastructure.gateway.PaymentGatewayFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class PaymentWebhookServiceImplTest {

    private InMemoryPaymentRepository paymentRepository;
    private InMemoryOrderRepository orderRepository;
    private InMemoryPaymentCallbackRepository callbackRepository;
    private InMemoryInvoiceRepository invoiceRepository;
    private InMemoryOutboxEventRepository outboxEventRepository;
    private InMemoryOrderStatusHistoryRepository historyRepository;
    private InMemoryRefundRepository refundRepository;
    private StubVnPayStrategy vnpayStrategy;
    private StubStringRedisTemplate redisTemplate;

    private PaymentWebhookServiceImpl webhookService;

    private Order testOrder;
    private Payment testPayment;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        paymentRepository = new InMemoryPaymentRepository();
        orderRepository = new InMemoryOrderRepository();
        callbackRepository = new InMemoryPaymentCallbackRepository();
        invoiceRepository = new InMemoryInvoiceRepository();
        outboxEventRepository = new InMemoryOutboxEventRepository();
        historyRepository = new InMemoryOrderStatusHistoryRepository();
        refundRepository = new InMemoryRefundRepository();

        vnpayStrategy = new StubVnPayStrategy();
        PaymentGatewayFactory gatewayFactory = new PaymentGatewayFactory(List.of(vnpayStrategy));

        // Pure JDK Dynamic Proxy - Bypasses ByteBuddy Agent on Windows Sandbox
        ValueOperations<String, String> valueOperations = (ValueOperations<String, String>) Proxy.newProxyInstance(
                ValueOperations.class.getClassLoader(),
                new Class<?>[]{ValueOperations.class},
                (proxy, method, args) -> {
                    if ("setIfAbsent".equals(method.getName())) {
                        return true;
                    }
                    return null;
                }
        );
        redisTemplate = new StubStringRedisTemplate(valueOperations);

        webhookService = new PaymentWebhookServiceImpl(
                paymentRepository,
                orderRepository,
                callbackRepository,
                invoiceRepository,
                outboxEventRepository,
                historyRepository,
                refundRepository,
                gatewayFactory,
                redisTemplate,
                new ObjectMapper().findAndRegisterModules()
        );

        testOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("NEXUS-ORD-3001")
                .userId(UUID.randomUUID())
                .status(OrderStatus.PENDING_PAYMENT)
                .totalAmount(new BigDecimal("250000.00"))
                .currency("VND")
                .build();
        orderRepository.save(testOrder);

        testPayment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(testOrder.getOrderId())
                .provider("VNPAY")
                .providerRef("NEXUS-ORD-3001_A1")
                .amount(new BigDecimal("250000.00"))
                .status(PaymentStatus.PENDING)
                .attemptNo(1)
                .build();
        paymentRepository.save(testPayment);
    }

    @Test
    @DisplayName("handleVnPayIpn: Valid success IPN updates Payment, Order, creates Invoice and Outbox (00)")
    void shouldProcessSuccessfulIpn() {
        Map<String, String> params = createValidIpnParams("00", "00", "25000000");

        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("00");
        assertThat(response.getMessage()).isEqualTo("Confirm Success");

        // Verify Payment -> SUCCEEDED
        Payment updatedPayment = paymentRepository.findById(testPayment.getPaymentId()).orElseThrow();
        assertThat(updatedPayment.getStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(updatedPayment.getPaidAt()).isNotNull();

        // Verify Order -> PAID
        Order updatedOrder = orderRepository.findById(testOrder.getOrderId()).orElseThrow();
        assertThat(updatedOrder.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(updatedOrder.getPaidAt()).isNotNull();

        // Verify Invoice created (ISSUED)
        Optional<Invoice> invoiceOpt = invoiceRepository.findByOrderId(testOrder.getOrderId());
        assertThat(invoiceOpt).isPresent();
        assertThat(invoiceOpt.get().getStatus()).isEqualTo(InvoiceStatus.ISSUED);
        assertThat(invoiceOpt.get().getInvoiceNumber()).isEqualTo("INV-NEXUS-ORD-3001");

        // Verify OutboxEvent created (order.paid.v1)
        assertThat(outboxEventRepository.events).hasSize(1);
        OutboxEvent event = outboxEventRepository.events.get(0);
        assertThat(event.getEventType()).isEqualTo("order.paid.v1");
        assertThat(event.getAggregateId()).isEqualTo(testOrder.getOrderId());
    }

    @Test
    @DisplayName("handleVnPayIpn: Deposit-offset auction order issues full Invoice and emits depositOffsetPending in order.paid.v1")
    void shouldIssueFullInvoiceAndEmitDepositOffsetPendingForAuctionVnPayPayment() {
        Order auctionOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-AUC-OFFSET")
                .auctionId(UUID.randomUUID())
                .source("AUCTION")
                .userId(UUID.randomUUID())
                .status(OrderStatus.PENDING_PAYMENT)
                .totalAmount(new BigDecimal("350000.00"))
                .currency("VND")
                .build();
        orderRepository.save(auctionOrder);

        Payment partialGatewayPayment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(auctionOrder.getOrderId())
                .provider("VNPAY")
                .providerRef("ORD-AUC-OFFSET_A1")
                .amount(new BigDecimal("250000.00"))
                .currency("VND")
                .status(PaymentStatus.PENDING)
                .attemptNo(1)
                .build();
        paymentRepository.save(partialGatewayPayment);

        Map<String, String> params = new HashMap<>();
        params.put("vnp_TxnRef", "ORD-AUC-OFFSET_A1");
        params.put("vnp_ResponseCode", "00");
        params.put("vnp_TransactionStatus", "00");
        params.put("vnp_TransactionNo", "14998877");
        params.put("vnp_Amount", "25000000");

        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("00");
        Invoice invoice = invoiceRepository.findByOrderId(auctionOrder.getOrderId()).orElseThrow();
        assertThat(invoice.getAmount()).isEqualByComparingTo("350000.00");

        OutboxEvent event = outboxEventRepository.events.get(0);
        assertThat(event.getEventType()).isEqualTo("order.paid.v1");
        assertThat(event.getPayload()).contains("\"depositOffsetPending\":true");
        assertThat(event.getPayload()).contains("\"totalAmount\":350000");
    }

    @Test
    @DisplayName("handleVnPayIpn: order.paid.v1 outbox event includes sellerIds and item sellerId")
    void shouldIncludeSellerIdsInOutboxPayload() throws Exception {
        UUID seller1 = UUID.randomUUID();
        UUID seller2 = UUID.randomUUID();

        OrderItem item1 = OrderItem.builder()
                .orderItemId(UUID.randomUUID())
                .orderId(testOrder.getOrderId())
                .skuId(UUID.randomUUID())
                .sellerId(seller1)
                .quantity(2)
                .unitPrice(new BigDecimal("100000.00"))
                .build();
        OrderItem item2 = OrderItem.builder()
                .orderItemId(UUID.randomUUID())
                .orderId(testOrder.getOrderId())
                .skuId(UUID.randomUUID())
                .sellerId(seller2)
                .quantity(1)
                .unitPrice(new BigDecimal("50000.00"))
                .build();

        OrderItemRepository orderItemRepository = org.mockito.Mockito.mock(OrderItemRepository.class);
        org.mockito.Mockito.when(orderItemRepository.findByOrderId(testOrder.getOrderId())).thenReturn(List.of(item1, item2));
        ReflectionTestUtils.setField(webhookService, "orderItemRepository", orderItemRepository);

        Map<String, String> params = createValidIpnParams("00", "00", "25000000");
        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("00");
        assertThat(outboxEventRepository.events).hasSize(1);
        OutboxEvent event = outboxEventRepository.events.get(0);
        assertThat(event.getEventType()).isEqualTo("order.paid.v1");

        ObjectMapper mapper = new ObjectMapper();
        Map<String, Object> payloadMap = mapper.readValue(event.getPayload(), Map.class);
        assertThat(payloadMap).containsKey("sellerIds");
        @SuppressWarnings("unchecked")
        List<String> sellerIds = (List<String>) payloadMap.get("sellerIds");
        assertThat(sellerIds).containsExactlyInAnyOrder(seller1.toString(), seller2.toString());

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) payloadMap.get("items");
        assertThat(items).hasSize(2);
        assertThat(items.get(0).get("sellerId")).isEqualTo(seller1.toString());
        assertThat(items.get(1).get("sellerId")).isEqualTo(seller2.toString());
    }

    @Test
    @DisplayName("handleVnPayIpn: Invalid checksum returns RspCode 97")
    void shouldReturn97WhenChecksumInvalid() {
        vnpayStrategy.setChecksumValid(false);
        Map<String, String> params = createValidIpnParams("00", "00", "25000000");

        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("97");
        assertThat(response.getMessage()).isEqualTo("Invalid Checksum");
    }

    @Test
    @DisplayName("handleVnPayIpn: Unknown providerRef returns RspCode 01")
    void shouldReturn01WhenOrderNotFound() {
        Map<String, String> params = createValidIpnParams("00", "00", "25000000");
        params.put("vnp_TxnRef", "NON_EXISTENT_REF");

        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("01");
        assertThat(response.getMessage()).isEqualTo("Order not found");
    }

    @Test
    @DisplayName("handleVnPayIpn: Idempotency returns RspCode 02 when already SUCCEEDED")
    void shouldReturn02WhenAlreadyConfirmed() {
        testPayment.setStatus(PaymentStatus.SUCCEEDED);
        paymentRepository.save(testPayment);

        Map<String, String> params = createValidIpnParams("00", "00", "25000000");

        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("02");
        assertThat(response.getMessage()).isEqualTo("Order already confirmed");
    }

    @Test
    @DisplayName("handleVnPayIpn: Mismatched amount returns RspCode 04")
    void shouldReturn04WhenAmountMismatch() {
        // vnp_Amount is 100,000 VND (10000000) instead of 250,000 VND
        Map<String, String> params = createValidIpnParams("00", "00", "10000000");

        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("04");
        assertThat(response.getMessage()).isEqualTo("Invalid Amount");
    }

    @Test
    @DisplayName("handleVnPayIpn: Auto-creates Refund when customer paid after Order was CANCELLED")
    void shouldAutoCreateRefundWhenOrderAlreadyCancelled() {
        testOrder.setStatus(OrderStatus.CANCELLED);
        orderRepository.save(testOrder);

        Map<String, String> params = createValidIpnParams("00", "00", "25000000");

        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("00");

        // Order remains CANCELLED (inventory not reinstated blindly)
        Order order = orderRepository.findById(testOrder.getOrderId()).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);

        // Refund record auto-created
        assertThat(refundRepository.refunds).hasSize(1);
        Refund refund = refundRepository.refunds.get(0);
        assertThat(refund.getPaymentId()).isEqualTo(testPayment.getPaymentId());
        assertThat(refund.getAmount()).isEqualByComparingTo("250000.00");
        assertThat(refund.getStatus()).isEqualTo("PENDING");
    }

    @Test
    @DisplayName("handleVnPayIpn: Failed responseCode marks Payment FAILED and preserves Order as PENDING_PAYMENT")
    void shouldMarkPaymentFailedWhenUserCancels() {
        // Code 24 = User cancelled on VNPAY
        Map<String, String> params = createValidIpnParams("24", "02", "25000000");

        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("00");

        Payment payment = paymentRepository.findById(testPayment.getPaymentId()).orElseThrow();
        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.FAILED);
        assertThat(payment.getFailureCode()).isEqualTo("24");

        // Order remains PENDING_PAYMENT for subsequent retry attempts
        Order order = orderRepository.findById(testOrder.getOrderId()).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);
    }

    @Test
    @DisplayName("handleVnPayIpn: Double Payment on already PAID order creates auto-refund and prevents duplicate Invoice/Outbox")
    void shouldCreateAutoRefundOnDoublePaymentWhenOrderAlreadyPaid() {
        testOrder.setStatus(OrderStatus.PAID);
        orderRepository.save(testOrder);

        Payment duplicateAttempt = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(testOrder.getOrderId())
                .attemptNo(2)
                .provider("VNPAY")
                .providerRef("NEXUS-ORD-3001_A2")
                .amount(new BigDecimal("250000.00"))
                .currency("VND")
                .status(PaymentStatus.PENDING)
                .build();
        paymentRepository.save(duplicateAttempt);

        Map<String, String> params = createValidIpnParams("00", "00", "25000000");
        params.put("vnp_TxnRef", "NEXUS-ORD-3001_A2");
        params.put("vnp_TransactionNo", "99887766");

        VnPayIpnResponse response = webhookService.handleVnPayIpn(params);

        assertThat(response.getRspCode()).isEqualTo("00");
        Payment updatedAttempt = paymentRepository.findById(duplicateAttempt.getPaymentId()).orElseThrow();
        assertThat(updatedAttempt.getStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(refundRepository.refunds).hasSize(1);
        assertThat(refundRepository.refunds.get(0).getReason()).contains("Duplicate payment");
        assertThat(invoiceRepository.findByOrderId(testOrder.getOrderId())).isEmpty();
        assertThat(outboxEventRepository.events).isEmpty();
    }

    @Test
    @DisplayName("handleVnPayReturn: Returns read-only view model without mutating database")
    void shouldHandleReturnUrlReadOnly() {
        testPayment.setStatus(PaymentStatus.SUCCEEDED);
        paymentRepository.save(testPayment);

        Map<String, String> params = createValidIpnParams("00", "00", "25000000");

        PaymentReturnResponse returnResponse = webhookService.handleVnPayReturn(params);

        assertThat(returnResponse).isNotNull();
        assertThat(returnResponse.isSuccess()).isTrue();
        assertThat(returnResponse.getOrderNumber()).isEqualTo("NEXUS-ORD-3001");
        assertThat(returnResponse.getProviderRef()).isEqualTo("NEXUS-ORD-3001_A1");
    }

    private Map<String, String> createValidIpnParams(String responseCode, String txnStatus, String amount) {
        Map<String, String> map = new HashMap<>();
        map.put("vnp_TxnRef", "NEXUS-ORD-3001_A1");
        map.put("vnp_TransactionNo", "14892837");
        map.put("vnp_Amount", amount);
        map.put("vnp_ResponseCode", responseCode);
        map.put("vnp_TransactionStatus", txnStatus);
        map.put("vnp_SecureHash", "VALID_HASH");
        return map;
    }

    // --- In-Memory Test Doubles ---
    private static class StubStringRedisTemplate extends org.springframework.data.redis.core.StringRedisTemplate {
        private final ValueOperations<String, String> valOps;

        StubStringRedisTemplate(ValueOperations<String, String> valOps) {
            this.valOps = valOps;
        }

        @Override
        public ValueOperations<String, String> opsForValue() {
            return valOps;
        }

        @Override
        public Boolean delete(String key) {
            return true;
        }
    }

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
            return store.values().stream().filter(p -> p.getOrderId().equals(orderId)).findFirst();
        }

        @Override
        public List<Payment> findPendingExpired(Instant threshold) {
            return new ArrayList<>();
        }
    }

    private static class InMemoryPaymentCallbackRepository implements PaymentCallbackRepository {
        @Override
        public PaymentCallback save(PaymentCallback callback) {
            return callback;
        }

        @Override
        public Optional<PaymentCallback> findById(UUID callbackId) {
            return Optional.empty();
        }

        @Override
        public Optional<PaymentCallback> findByProviderAndProviderEventId(String provider, String providerEventId) {
            return Optional.empty();
        }

        @Override
        public boolean existsByProviderAndProviderEventId(String provider, String providerEventId) {
            return false;
        }

        @Override
        public List<PaymentCallback> findUnprocessedForUpdate(int limit) {
            return new ArrayList<>();
        }
    }

    private static class InMemoryInvoiceRepository implements InvoiceRepository {
        private final Map<UUID, Invoice> store = new HashMap<>();

        @Override
        public Invoice save(Invoice invoice) {
            store.put(invoice.getOrderId(), invoice);
            return invoice;
        }

        @Override
        public Optional<Invoice> findById(UUID invoiceId) {
            return Optional.empty();
        }

        @Override
        public Optional<Invoice> findByOrderId(UUID orderId) {
            return Optional.ofNullable(store.get(orderId));
        }

        @Override
        public Optional<Invoice> findByInvoiceNumber(String invoiceNumber) {
            return Optional.empty();
        }
    }

    private static class InMemoryOutboxEventRepository implements OutboxEventRepository {
        final List<OutboxEvent> events = new ArrayList<>();

        @Override
        public OutboxEvent save(OutboxEvent outboxEvent) {
            events.add(outboxEvent);
            return outboxEvent;
        }

        @Override
        public Optional<OutboxEvent> findById(UUID id) {
            return Optional.empty();
        }

        @Override
        public List<OutboxEvent> findPendingEvents(int limit) {
            return new ArrayList<>();
        }
    }

    private static class InMemoryOrderStatusHistoryRepository implements OrderStatusHistoryRepository {
        @Override
        public OrderStatusHistory save(OrderStatusHistory history) {
            return history;
        }

        @Override
        public List<OrderStatusHistory> findByOrderId(UUID orderId) {
            return new ArrayList<>();
        }
    }

    private static class InMemoryRefundRepository implements RefundRepository {
        final List<Refund> refunds = new ArrayList<>();

        @Override
        public Refund save(Refund refund) {
            refunds.add(refund);
            return refund;
        }

        @Override
        public Optional<Refund> findById(UUID refundId) {
            return Optional.empty();
        }

        @Override
        public List<Refund> findByPaymentId(UUID paymentId) {
            return new ArrayList<>();
        }

        @Override
        public List<Refund> findByOrderId(UUID orderId) {
            return new ArrayList<>();
        }

        public List<Refund> findPendingRefunds(int limit) {
            return refunds.stream()
                    .filter(r -> "PENDING".equals(r.getStatus()))
                    .limit(limit)
                    .toList();
        }
    }

    private static class StubVnPayStrategy implements PaymentGatewayStrategy {
        private boolean checksumValid = true;

        void setChecksumValid(boolean valid) {
            this.checksumValid = valid;
        }

        @Override
        public PaymentProvider getProvider() {
            return PaymentProvider.VNPAY;
        }

        @Override
        public PaymentSessionResult createPaymentSession(Payment payment, String orderNumber, String clientIp) {
            return null;
        }

        @Override
        public WebhookVerificationResult verifyWebhook(Map<String, String> queryParams) {
            return WebhookVerificationResult.builder()
                    .isValid(checksumValid)
                    .providerRef(queryParams.get("vnp_TxnRef"))
                    .transactionNo(queryParams.get("vnp_TransactionNo"))
                    .amount(new BigDecimal("250000.00"))
                    .isSuccess("00".equals(queryParams.get("vnp_ResponseCode")))
                    .responseCode(queryParams.get("vnp_ResponseCode"))
                    .build();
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
