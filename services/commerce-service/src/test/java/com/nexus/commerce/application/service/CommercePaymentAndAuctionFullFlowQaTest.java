package com.nexus.commerce.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.InternalCommerceEventRequest;
import com.nexus.commerce.application.dto.PaymentInitiateRequest;
import com.nexus.commerce.application.dto.PaymentInitiateResponse;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.VnPayIpnResponse;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.application.dto.request.EnsureAuctionOrderRequest;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.port.out.AuctionDepositClientPort;
import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.application.port.out.CheckoutRepositoryPort;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.application.port.out.UserWalletClientPort;
import com.nexus.commerce.application.port.out.WalletEscrowResult;
import com.nexus.commerce.domain.model.Invoice;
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
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * [SCRUM-193] Full-Flow QA Suite for commerce-service:
 * 1. Auction order sync deduplication between auction.settled.v1 and ensureAuctionOrder.
 * 2. AUCTION_WIN paid via Nexus Wallet (10% held deposit settlement + 90% debit, uq_payment_attempt / ck_payment_attempt safety).
 * 3. AUCTION_WIN paid via VNPay (90% gateway charge, depositOffsetPending=true outbox, full 100% Invoice).
 * 4. VNPay Webhook Idempotency & payment_callback unique constraint safety on repeated/cancelled IPNs.
 * 5. Structured order.cancelled.v1 outbox across BUYER, SELLER, and ADMIN cancellations + Seller GHN shipment & disbursement lifecycle.
 */
class CommercePaymentAndAuctionFullFlowQaTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private StatefulOrderRepository orderRepository;
    private StatefulPaymentRepository paymentRepository;
    private StatefulPaymentCallbackRepository callbackRepository;
    private StatefulInvoiceRepository invoiceRepository;
    private StatefulOutboxRepository outboxRepository;
    private StatefulHistoryRepository historyRepository;
    private StatefulRefundRepository refundRepository;
    private OrderItemRepository orderItemRepository;

    private FulfillmentClientPort fulfillmentClientPort;
    private UserWalletClientPort userWalletClientPort;
    private AuctionDepositClientPort auctionDepositClientPort;
    private PaymentGatewayFactory paymentGatewayFactory;
    private PaymentGatewayStrategy vnpayStrategy;
    private JdbcTemplate inboxJdbcTemplate;
    private Map<UUID, String> commerceInboxStatuses;

    private AuctionOrderEventHandlerService auctionOrderEventHandlerService;
    private PaymentApplicationService paymentApplicationService;
    private PaymentServiceImpl paymentService;
    private PaymentWebhookServiceImpl paymentWebhookService;
    private OrderApplicationService orderApplicationService;
    private ShipmentApplicationService shipmentApplicationService;

    @BeforeEach
    void setUp() {
        orderRepository = new StatefulOrderRepository();
        paymentRepository = new StatefulPaymentRepository();
        callbackRepository = new StatefulPaymentCallbackRepository();
        invoiceRepository = new StatefulInvoiceRepository();
        outboxRepository = new StatefulOutboxRepository();
        historyRepository = new StatefulHistoryRepository();
        refundRepository = new StatefulRefundRepository();

        orderItemRepository = mock(OrderItemRepository.class);
        when(orderItemRepository.findByOrderId(any(UUID.class)))
                .thenAnswer(inv -> orderRepository.findById(inv.getArgument(0))
                        .map(Order::getItems)
                        .orElse(List.of()));

        fulfillmentClientPort = mock(FulfillmentClientPort.class);
        userWalletClientPort = mock(UserWalletClientPort.class);
        auctionDepositClientPort = mock(AuctionDepositClientPort.class);
        paymentGatewayFactory = mock(PaymentGatewayFactory.class);
        vnpayStrategy = mock(PaymentGatewayStrategy.class);
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);

        when(vnpayStrategy.createPaymentSession(any(Payment.class), anyString(), anyString()))
                .thenAnswer(inv -> {
                    Payment p = inv.getArgument(0);
                    return PaymentSessionResult.builder()
                            .providerRef(p.getProviderRef())
                            .paymentUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=" + p.getProviderRef())
                            .build();
                });

        when(vnpayStrategy.verifyWebhook(anyMap()))
                .thenAnswer(inv -> {
                    @SuppressWarnings("unchecked")
                    Map<String, String> params = inv.getArgument(0);
                    boolean valid = !"INVALID_HASH".equals(params.get("vnp_SecureHash"));
                    return WebhookVerificationResult.builder()
                            .isValid(valid)
                            .providerRef(params.get("vnp_TxnRef"))
                            .transactionNo(params.get("vnp_TransactionNo"))
                            .responseCode(params.get("vnp_ResponseCode"))
                            .build();
                });

        commerceInboxStatuses = new HashMap<>();
        inboxJdbcTemplate = mock(JdbcTemplate.class);
        when(inboxJdbcTemplate.queryForList(anyString(), eq(String.class), any(UUID.class)))
                .thenAnswer(inv -> {
                    UUID eventId = inv.getArgument(2);
                    String status = commerceInboxStatuses.get(eventId);
                    return status == null ? List.of() : List.of(status);
                });
        doAnswer(inv -> {
            String sql = inv.getArgument(0);
            if (sql.contains("INSERT INTO inbox_event")) {
                UUID eventId = inv.getArgument(1);
                commerceInboxStatuses.put(eventId, "RECEIVED");
            } else if (sql.contains("UPDATE inbox_event")) {
                UUID eventId = inv.getArgument(1);
                commerceInboxStatuses.put(eventId, "PROCESSED");
            }
            return 1;
        }).when(inboxJdbcTemplate).update(anyString(), any(Object[].class));

        auctionOrderEventHandlerService = new AuctionOrderEventHandlerService(
                inboxJdbcTemplate,
                objectMapper,
                orderRepository,
                historyRepository
        );

        paymentApplicationService = new PaymentApplicationService(
                paymentRepository,
                callbackRepository,
                paymentGatewayFactory,
                orderRepository,
                historyRepository,
                fulfillmentClientPort,
                objectMapper
        );
        paymentApplicationService.setAuctionDepositClientPort(auctionDepositClientPort);

        paymentService = new PaymentServiceImpl(orderRepository, paymentRepository, paymentGatewayFactory);
        paymentService.setAuctionDepositClientPort(auctionDepositClientPort);

        paymentWebhookService = new PaymentWebhookServiceImpl(
                paymentRepository,
                orderRepository,
                callbackRepository,
                invoiceRepository,
                outboxRepository,
                historyRepository,
                refundRepository,
                paymentGatewayFactory,
                null,
                objectMapper
        );
        ReflectionTestUtils.setField(paymentWebhookService, "orderItemRepository", orderItemRepository);
        ReflectionTestUtils.setField(paymentWebhookService, "fulfillmentClientPort", fulfillmentClientPort);

        TransactionTemplate passthroughTx = new TransactionTemplate() {
            @Override
            public <T> T execute(TransactionCallback<T> action) {
                TransactionStatus status = new SimpleTransactionStatus();
                return action.doInTransaction(status);
            }
        };

        orderApplicationService = new OrderApplicationService(
                orderRepository,
                mock(CheckoutRepositoryPort.class),
                mock(CartRepositoryPort.class),
                historyRepository,
                fulfillmentClientPort,
                paymentApplicationService,
                null,
                passthroughTx
        );
        ReflectionTestUtils.setField(orderApplicationService, "outboxEventRepository", outboxRepository);
        ReflectionTestUtils.setField(orderApplicationService, "paymentRepository", paymentRepository);
        orderApplicationService.setUserWalletClientPort(userWalletClientPort);
        orderApplicationService.setAuctionDepositClientPort(auctionDepositClientPort);

        shipmentApplicationService = new ShipmentApplicationService(
                orderRepository,
                historyRepository,
                fulfillmentClientPort,
                objectMapper
        );
        ReflectionTestUtils.setField(shipmentApplicationService, "paymentRepository", paymentRepository);
        shipmentApplicationService.setOrderApplicationService(orderApplicationService);
    }

    @Test
    @DisplayName("Scope 1: auction.settled.v1 and ensureAuctionOrder never create duplicate orders for the same auctionId")
    void scope1_auctionSettledAndEnsureAuctionOrder_neverCreatesDuplicateOrder() {
        UUID auctionA = UUID.randomUUID();
        UUID winnerA = UUID.randomUUID();
        UUID sellerA = UUID.randomUUID();
        UUID productA = UUID.randomUUID();
        UUID skuA = UUID.randomUUID();
        BigDecimal priceA = new BigDecimal("5000000");

        when(auctionDepositClientPort.getHeldDepositAmount(auctionA, winnerA)).thenReturn(new BigDecimal("500000"));

        // Case A: Event arrives first, followed by duplicate event replay, then Buyer calls ensureAuctionOrder
        UUID settledEventId = UUID.randomUUID();
        Map<String, Object> settledPayload = Map.of(
                "auctionId", auctionA.toString(),
                "winnerId", winnerA.toString(),
                "sellerId", sellerA.toString(),
                "productId", productA.toString(),
                "skuId", skuA.toString(),
                "finalPrice", priceA,
                "productNameSnapshot", "Leica M6 Vintage Camera",
                "paymentDeadlineAt", Instant.now().plus(24, ChronoUnit.HOURS).toString()
        );

        boolean firstProcessed = auctionOrderEventHandlerService.processEvent(new InternalCommerceEventRequest(
                settledEventId, "auction.settled.v1", "auction-service", settledPayload, "trace-1"
        ));
        boolean replaySameEvent = auctionOrderEventHandlerService.processEvent(new InternalCommerceEventRequest(
                settledEventId, "auction.settled.v1", "auction-service", settledPayload, "trace-1"
        ));
        boolean replayDifferentEventIdSameAuction = auctionOrderEventHandlerService.processEvent(new InternalCommerceEventRequest(
                UUID.randomUUID(), "auction.settled.v1", "auction-service", settledPayload, "trace-2"
        ));

        OrderResponse ensuredFromEvent = orderApplicationService.ensureAuctionOrder(
                winnerA,
                new EnsureAuctionOrderRequest(auctionA, productA, skuA, sellerA, "Leica M6 Vintage Camera", null, priceA, null),
                "127.0.0.1"
        );

        assertThat(firstProcessed).isTrue();
        assertThat(replaySameEvent).isFalse();
        assertThat(replayDifferentEventIdSameAuction).isTrue();
        assertThat(orderRepository.countByAuctionId(auctionA)).isEqualTo(1);
        assertThat(ensuredFromEvent.source()).isEqualTo("AUCTION");
        assertThat(ensuredFromEvent.auctionDepositAmount()).isEqualByComparingTo("500000");

        // Case B: Buyer hits ensureAuctionOrder BEFORE auction.settled.v1 arrives via Outbox relay
        UUID auctionB = UUID.randomUUID();
        UUID winnerB = UUID.randomUUID();
        when(auctionDepositClientPort.getHeldDepositAmount(auctionB, winnerB)).thenReturn(new BigDecimal("300000"));

        OrderResponse ensuredFirst = orderApplicationService.ensureAuctionOrder(
                winnerB,
                new EnsureAuctionOrderRequest(auctionB, productA, skuA, sellerA, "Rolex Datejust", null, new BigDecimal("3000000"), null),
                "127.0.0.1"
        );

        auctionOrderEventHandlerService.processEvent(new InternalCommerceEventRequest(
                UUID.randomUUID(),
                "auction.settled.v1",
                "auction-service",
                Map.of(
                        "auctionId", auctionB.toString(),
                        "winnerId", winnerB.toString(),
                        "sellerId", sellerA.toString(),
                        "productId", productA.toString(),
                        "skuId", skuA.toString(),
                        "finalPrice", new BigDecimal("3000000")
                ),
                "trace-3"
        ));

        assertThat(orderRepository.countByAuctionId(auctionB)).isEqualTo(1);
        assertThat(orderRepository.findByAuctionId(auctionB)).get()
                .extracting(Order::getOrderId)
                .isEqualTo(ensuredFirst.orderId());
    }

    @Test
    @DisplayName("Scope 2 + Bug 1 & 2: AUCTION_WIN paid via Nexus Wallet settles 10% held deposit + 90% remainder without uq_payment_attempt / ck_payment_attempt collision")
    void scope2_auctionWin_payWithNexusWallet_settlesHeldDepositAndUpgradesPendingAttemptCleanly() throws Exception {
        UUID auctionId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        BigDecimal totalAmount = new BigDecimal("5000000");
        BigDecimal heldDeposit = new BigDecimal("500000"); // 10% deposit held in wallet

        when(auctionDepositClientPort.getHeldDepositAmount(auctionId, buyerId)).thenReturn(heldDeposit);

        // Step 1: Buyer opens settlement page -> ensureAuctionOrder pre-creates attempt_no = 1 PENDING VNPay payment (4,500,000 VND)
        OrderResponse ensured = orderApplicationService.ensureAuctionOrder(
                buyerId,
                new EnsureAuctionOrderRequest(auctionId, productId, skuId, sellerId, "MacBook Pro Auction", null, totalAmount,
                        Instant.now().plus(24, ChronoUnit.HOURS)),
                "127.0.0.1"
        );
        assertThat(paymentRepository.findAllByOrderId(ensured.orderId())).hasSize(1);
        assertThat(paymentRepository.findAllByOrderId(ensured.orderId()).get(0).getAttemptNo()).isEqualTo(1);
        assertThat(paymentRepository.findAllByOrderId(ensured.orderId()).get(0).getAmount()).isEqualByComparingTo("4500000");

        UUID walletTxId = UUID.randomUUID();
        when(userWalletClientPort.settleAndDebitBuyer(
                eq(buyerId),
                eq(totalAmount),
                eq(heldDeposit),
                eq(ensured.orderNumber()),
                eq(auctionId.toString()),
                anyString()
        )).thenReturn(WalletEscrowResult.success(buyerId, totalAmount, ensured.orderNumber()));

        // Step 2: Buyer pays via Nexus Wallet -> must NOT violate uq_payment_attempt(order_id, 1)
        OrderResponse paidResp = orderApplicationService.payOrderWithWallet(buyerId, ensured.orderId().toString());

        assertThat(paidResp.status()).isEqualTo(OrderStatus.PAID);
        verify(userWalletClientPort).settleAndDebitBuyer(
                eq(buyerId), eq(totalAmount), eq(heldDeposit), eq(ensured.orderNumber()), eq(auctionId.toString()), anyString()
        );
        verify(userWalletClientPort, never()).debitBuyer(any(), any(), anyString(), anyString());

        // Verify reservation commit passes auctionId (not null)
        verify(fulfillmentClientPort).commitReservation(eq(auctionId), eq(ensured.orderId()), eq(ensured.orderNumber()));

        // Verify payment row was upgraded cleanly in-place to WALLET / SUCCEEDED (attemptNo=1, amount=5,000,000)
        List<Payment> orderPayments = paymentRepository.findAllByOrderId(ensured.orderId());
        assertThat(orderPayments).hasSize(1);
        assertThat(orderPayments.get(0).getProvider()).isEqualTo("WALLET");
        assertThat(orderPayments.get(0).getStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(orderPayments.get(0).getAmount()).isEqualByComparingTo("5000000");

        // Verify order.paid.v1 outbox carries depositSettled=true & depositSettledAmount=500000 for auction-service
        OutboxEvent paidEvent = outboxRepository.findLatestByAggregateId(ensured.orderId(), "order.paid.v1");
        assertThat(paidEvent).isNotNull();
        Map<String, Object> payload = objectMapper.readValue(paidEvent.getPayload(), new TypeReference<>() {});
        assertThat(payload.get("auctionId")).isEqualTo(auctionId.toString());
        assertThat(payload.get("provider")).isEqualTo("WALLET");
        assertThat(payload.get("depositSettled")).isEqualTo(true);
        assertThat(new BigDecimal(payload.get("depositSettledAmount").toString())).isEqualByComparingTo("500000");

        // Edge case: Buyer failed 3 VNPay attempts (attempt 1..3 FAILED) and then switches to Nexus Wallet -> must respect ck_payment_attempt (1..3)
        UUID auction2 = UUID.randomUUID();
        when(auctionDepositClientPort.getHeldDepositAmount(auction2, buyerId)).thenReturn(new BigDecimal("200000"));
        OrderResponse order2 = orderApplicationService.ensureAuctionOrder(
                buyerId,
                new EnsureAuctionOrderRequest(auction2, productId, skuId, sellerId, "Sony Lens", null, new BigDecimal("2000000"),
                        Instant.now().plus(24, ChronoUnit.HOURS)),
                "127.0.0.1"
        );
        // Mark attempt 1 FAILED, create & fail attempts 2 and 3
        Payment a1 = paymentRepository.findLatestByOrderId(order2.orderId()).orElseThrow();
        a1.setStatus(PaymentStatus.FAILED);
        paymentRepository.save(a1);
        for (int attempt = 2; attempt <= 3; attempt++) {
            PaymentInitiationHelper.failAttempt(paymentService, paymentRepository, order2.orderId(), buyerId, attempt);
        }
        when(userWalletClientPort.settleAndDebitBuyer(eq(buyerId), any(), any(), eq(order2.orderNumber()), eq(auction2.toString()), anyString()))
                .thenReturn(WalletEscrowResult.success(buyerId, new BigDecimal("2000000"), order2.orderNumber()));

        OrderResponse paidAfter3Failures = orderApplicationService.payOrderWithWallet(buyerId, order2.orderId().toString());
        assertThat(paidAfter3Failures.status()).isEqualTo(OrderStatus.PAID);
        assertThat(paymentRepository.findAllByOrderId(order2.orderId()))
                .allMatch(p -> p.getAttemptNo() >= 1 && p.getAttemptNo() <= 3);
        assertThat(paymentRepository.findLatestByOrderId(order2.orderId())).get()
                .extracting(Payment::getProvider, Payment::getStatus)
                .containsExactly("WALLET", PaymentStatus.SUCCEEDED);
    }

    @Test
    @DisplayName("Scope 3 & 4 + Bug 2 & 4: AUCTION_WIN via VNPay charges 90%, emits depositOffsetPending=true, handles cancelled '0' callbacks & IPN replays idempotently")
    void scope3And4_auctionWin_vnPay90PercentGateway_callbackSafety_andStrictWebhookIdempotency() throws Exception {
        UUID auctionId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        BigDecimal totalAmount = new BigDecimal("10000000");
        BigDecimal heldDeposit = new BigDecimal("1000000"); // 10% held deposit
        BigDecimal expectedGatewayAmount = new BigDecimal("9000000"); // 90% remaining

        when(auctionDepositClientPort.getHeldDepositAmount(auctionId, buyerId)).thenReturn(heldDeposit);

        auctionOrderEventHandlerService.processEvent(new InternalCommerceEventRequest(
                UUID.randomUUID(),
                "auction.settled.v1",
                "auction-service",
                Map.of(
                        "auctionId", auctionId.toString(),
                        "winnerId", buyerId.toString(),
                        "sellerId", sellerId.toString(),
                        "productId", productId.toString(),
                        "skuId", skuId.toString(),
                        "finalPrice", totalAmount,
                        "productNameSnapshot", "Omega Speedmaster"
                ),
                "trace-vnpay"
        ));
        Order auctionOrder = orderRepository.findByAuctionId(auctionId).orElseThrow();

        // Attempt 1: Initiate VNPay -> must charge only 9,000,000 VND (totalAmount - heldDeposit)
        PaymentInitiateResponse attempt1 = paymentService.initiatePayment(
                PaymentInitiateRequest.builder().orderId(auctionOrder.getOrderId()).provider(PaymentProvider.VNPAY).build(),
                buyerId,
                "127.0.0.1"
        );
        Payment p1 = paymentRepository.findById(attempt1.getPaymentId()).orElseThrow();
        assertThat(p1.getAmount()).isEqualByComparingTo(expectedGatewayAmount);

        // Customer cancels on VNPay page (vnp_TransactionNo = "0", vnp_ResponseCode = "24")
        VnPayIpnResponse cancel1 = paymentWebhookService.handleVnPayIpn(Map.of(
                "vnp_TxnRef", attempt1.getProviderRef(),
                "vnp_TransactionNo", "0",
                "vnp_ResponseCode", "24",
                "vnp_TransactionStatus", "02",
                "vnp_Amount", "900000000",
                "vnp_SecureHash", "VALID"
        ));
        assertThat(cancel1.getRspCode()).isEqualTo("00");
        assertThat(orderRepository.findById(auctionOrder.getOrderId()).orElseThrow().getStatus())
                .isEqualTo(OrderStatus.PENDING_PAYMENT);

        // Attempt 2: Customer retries and cancels again with vnp_TransactionNo = "0" -> Bug 4 check: must NOT violate uq_payment_callback_event!
        PaymentInitiateResponse attempt2 = paymentService.initiatePayment(
                PaymentInitiateRequest.builder().orderId(auctionOrder.getOrderId()).provider(PaymentProvider.VNPAY).build(),
                buyerId,
                "127.0.0.1"
        );
        VnPayIpnResponse cancel2 = paymentWebhookService.handleVnPayIpn(Map.of(
                "vnp_TxnRef", attempt2.getProviderRef(),
                "vnp_TransactionNo", "0",
                "vnp_ResponseCode", "24",
                "vnp_TransactionStatus", "02",
                "vnp_Amount", "900000000",
                "vnp_SecureHash", "VALID"
        ));
        assertThat(cancel2.getRspCode()).isEqualTo("00");
        assertThat(callbackRepository.count()).isEqualTo(2);

        // Attempt 3: Customer succeeds on VNPay
        PaymentInitiateResponse attempt3 = paymentService.initiatePayment(
                PaymentInitiateRequest.builder().orderId(auctionOrder.getOrderId()).provider(PaymentProvider.VNPAY).build(),
                buyerId,
                "127.0.0.1"
        );
        Map<String, String> successIpn = Map.of(
                "vnp_TxnRef", attempt3.getProviderRef(),
                "vnp_TransactionNo", "14992001",
                "vnp_ResponseCode", "00",
                "vnp_TransactionStatus", "00",
                "vnp_Amount", "900000000",
                "vnp_SecureHash", "VALID"
        );

        VnPayIpnResponse firstSuccess = paymentWebhookService.handleVnPayIpn(successIpn);
        assertThat(firstSuccess.getRspCode()).isEqualTo("00");

        // Verify Order -> PAID, Invoice = full 10,000,000, commitReservation called with auctionId
        Order paidOrder = orderRepository.findById(auctionOrder.getOrderId()).orElseThrow();
        assertThat(paidOrder.getStatus()).isEqualTo(OrderStatus.PAID);
        Invoice invoice = invoiceRepository.findByOrderId(paidOrder.getOrderId()).orElseThrow();
        assertThat(invoice.getAmount()).isEqualByComparingTo(totalAmount);
        verify(fulfillmentClientPort, times(1)).commitReservation(eq(auctionId), eq(paidOrder.getOrderId()), eq("14992001"));

        // Verify order.paid.v1 outbox instructs auction-service to settle 10% held deposit (depositOffsetPending=true)
        List<OutboxEvent> paidEvents = outboxRepository.findAllByAggregateId(paidOrder.getOrderId(), "order.paid.v1");
        assertThat(paidEvents).hasSize(1);
        Map<String, Object> paidPayload = objectMapper.readValue(paidEvents.get(0).getPayload(), new TypeReference<>() {});
        assertThat(paidPayload.get("depositOffsetPending")).isEqualTo(true);
        assertThat(new BigDecimal(paidPayload.get("depositOffsetAmount").toString())).isEqualByComparingTo("1000000");
        assertThat(new BigDecimal(paidPayload.get("paidGatewayAmount").toString())).isEqualByComparingTo("9000000");
        assertThat(new BigDecimal(paidPayload.get("totalAmount").toString())).isEqualByComparingTo("10000000");

        // Scope 4: Replay exact same VNPay IPN webhook (both immediate lock hit & post-lock expiry retry)
        VnPayIpnResponse concurrentReplay = paymentWebhookService.handleVnPayIpn(successIpn);
        assertThat(concurrentReplay.getRspCode()).isEqualTo("02");

        // Simulate lock TTL expired (>30s later) and VNPay retries IPN 2 more times
        @SuppressWarnings("unchecked")
        Map<String, Instant> lockStore = (Map<String, Instant>) ReflectionTestUtils.getField(paymentWebhookService, "localLockStore");
        lockStore.clear();
        VnPayIpnResponse postLockReplay1 = paymentWebhookService.handleVnPayIpn(successIpn);
        lockStore.clear();
        VnPayIpnResponse postLockReplay2 = paymentWebhookService.handleVnPayIpn(successIpn);

        assertThat(postLockReplay1.getRspCode()).isEqualTo("02");
        assertThat(postLockReplay2.getRspCode()).isEqualTo("02");

        // Strictly zero duplicate side effects
        assertThat(invoiceRepository.count()).isEqualTo(1);
        assertThat(outboxRepository.findAllByAggregateId(paidOrder.getOrderId(), "order.paid.v1")).hasSize(1);
        assertThat(refundRepository.findByOrderId(paidOrder.getOrderId())).isEmpty();
        verify(fulfillmentClientPort, times(1)).commitReservation(any(), eq(paidOrder.getOrderId()), anyString());
    }

    @Test
    @DisplayName("Bug 3: BUYER, SELLER, and ADMIN order cancellations all emit structured order.cancelled.v1 outbox and cancel stale PENDING payments")
    void bug3_orderCancellations_emitStructuredOrderCancelledOutboxForAllRoles() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();

        // 1. Buyer cancels PENDING_PAYMENT AUCTION order -> must emit BUYER_REFUSED_PAYMENT for auction-service deposit forfeiture
        UUID auctionId = UUID.randomUUID();
        when(auctionDepositClientPort.getHeldDepositAmount(auctionId, buyerId)).thenReturn(new BigDecimal("400000"));
        OrderResponse auctionOrder = orderApplicationService.ensureAuctionOrder(
                buyerId,
                new EnsureAuctionOrderRequest(auctionId, productId, skuId, sellerId, "Auction Guitar", null, new BigDecimal("4000000"),
                        Instant.now().plus(24, ChronoUnit.HOURS)),
                "127.0.0.1"
        );
        orderApplicationService.cancelOrder(buyerId, "BUYER", auctionOrder.orderId().toString(), "Tôi đổi ý không mua nữa");

        OutboxEvent buyerCancelOutbox = outboxRepository.findLatestByAggregateId(auctionOrder.orderId(), "order.cancelled.v1");
        assertThat(buyerCancelOutbox).isNotNull();
        Map<String, Object> buyerPayload = objectMapper.readValue(buyerCancelOutbox.getPayload(), new TypeReference<>() {});
        assertThat(buyerPayload.get("cancelledByRole")).isEqualTo("BUYER");
        assertThat(buyerPayload.get("reasonCode")).isEqualTo("BUYER_REFUSED_PAYMENT");
        assertThat(paymentRepository.findLatestByOrderId(auctionOrder.orderId())).get()
                .extracting(Payment::getStatus).isEqualTo(PaymentStatus.CANCELLED);

        // 2. Seller cancels CONFIRMED CART order -> must emit order.cancelled.v1 with checkoutId & SELLER_CANCELLED for fulfillment stock release
        UUID checkoutSellerCancel = UUID.randomUUID();
        Order sellerOrder = seedCartOrder(buyerId, sellerId, checkoutSellerCancel, productId, skuId, OrderStatus.CONFIRMED, "COD");
        orderApplicationService.updateSellerOrderStatus(sellerId, sellerOrder.getOrderId().toString(), "CANCELLED", "Kho báo lỗi ngoại quan");

        OutboxEvent sellerCancelOutbox = outboxRepository.findLatestByAggregateId(sellerOrder.getOrderId(), "order.cancelled.v1");
        assertThat(sellerCancelOutbox).isNotNull();
        Map<String, Object> sellerPayload = objectMapper.readValue(sellerCancelOutbox.getPayload(), new TypeReference<>() {});
        assertThat(sellerPayload.get("cancelledByRole")).isEqualTo("SELLER");
        assertThat(sellerPayload.get("reasonCode")).isEqualTo("SELLER_CANCELLED");
        assertThat(sellerPayload.get("checkoutId")).isEqualTo(checkoutSellerCancel.toString());

        // 3. Admin cancels PAID CART order -> must emit order.cancelled.v1 with ADMIN_CANCELLED
        UUID checkoutAdminCancel = UUID.randomUUID();
        Order adminOrder = seedCartOrder(buyerId, sellerId, checkoutAdminCancel, productId, skuId, OrderStatus.PAID, "VNPAY");
        orderApplicationService.updateAdminOrderStatus(adminId, adminOrder.getOrderId().toString(), "CANCELLED", "Hủy theo yêu cầu kiểm soát rủi ro");

        OutboxEvent adminCancelOutbox = outboxRepository.findLatestByAggregateId(adminOrder.getOrderId(), "order.cancelled.v1");
        assertThat(adminCancelOutbox).isNotNull();
        Map<String, Object> adminPayload = objectMapper.readValue(adminCancelOutbox.getPayload(), new TypeReference<>() {});
        assertThat(adminPayload.get("cancelledByRole")).isEqualTo("ADMIN");
        assertThat(adminPayload.get("reasonCode")).isEqualTo("ADMIN_CANCELLED");
        assertThat(adminPayload.get("checkoutId")).isEqualTo(checkoutAdminCancel.toString());
    }

    @Test
    @DisplayName("Scope 5: CART order VNPay payment commits checkoutId reservation -> Seller confirms -> Creates GHN shipment -> Carrier delivers & disburses Seller wallet")
    void scope5_cartOrderPaid_sellerConfirmsAndCreatesGhnShipment_carrierProgressionDisbursesSellerOnce() {
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();

        Order cartOrder = seedCartOrder(buyerId, sellerId, checkoutId, productId, skuId, OrderStatus.PENDING_PAYMENT, null);
        PaymentInitiateResponse vnpInit = paymentService.initiatePayment(
                PaymentInitiateRequest.builder().orderId(cartOrder.getOrderId()).provider(PaymentProvider.VNPAY).build(),
                buyerId,
                "127.0.0.1"
        );

        // Pay via VNPay IPN -> must pass checkoutId (not null!) to commitReservation
        VnPayIpnResponse ipnResp = paymentWebhookService.handleVnPayIpn(Map.of(
                "vnp_TxnRef", vnpInit.getProviderRef(),
                "vnp_TransactionNo", "15880011",
                "vnp_ResponseCode", "00",
                "vnp_TransactionStatus", "00",
                "vnp_Amount", "150000000",
                "vnp_SecureHash", "VALID"
        ));
        assertThat(ipnResp.getRspCode()).isEqualTo("00");
        verify(fulfillmentClientPort).commitReservation(eq(checkoutId), eq(cartOrder.getOrderId()), eq("15880011"));

        // Seller confirms order: PAID -> CONFIRMED
        OrderResponse confirmed = orderApplicationService.updateSellerOrderStatus(
                sellerId, cartOrder.getOrderId().toString(), "CONFIRMED", "Đã kiểm tra hàng sẵn sàng đóng gói"
        );
        assertThat(confirmed.status()).isEqualTo(OrderStatus.CONFIRMED);

        // Seller creates GHN waybill: CONFIRMED -> PROCESSING
        when(fulfillmentClientPort.createShipment(anyMap())).thenReturn(Map.of(
                "shipmentId", UUID.randomUUID().toString(),
                "orderId", cartOrder.getOrderId().toString(),
                "carrierCode", "GHN",
                "trackingNumber", "GHN888999VN",
                "status", "CREATED",
                "shippingFee", new BigDecimal("32000")
        ));

        Map<String, Object> createdShipment = shipmentApplicationService.createShipment(sellerId, cartOrder.getOrderId().toString());
        assertThat(createdShipment.get("trackingNumber")).isEqualTo("GHN888999VN");

        Order afterShipmentCreate = orderRepository.findById(cartOrder.getOrderId()).orElseThrow();
        assertThat(afterShipmentCreate.getStatus()).isEqualTo(OrderStatus.PROCESSING);
        assertThat(afterShipmentCreate.getTrackingNumber()).isEqualTo("GHN888999VN");
        assertThat(afterShipmentCreate.getCarrierCode()).isEqualTo("GHN");

        // Carrier callbacks: PROCESSING -> SHIPPED -> stale PROCESSING ignored -> DELIVERED -> duplicate DELIVERED ignored
        shipmentApplicationService.applyShipmentCallback(cartOrder.getOrderId(), "SHIPPED", "GHN888999VN", "GHN", "Shipper đang giao");
        assertThat(orderRepository.findById(cartOrder.getOrderId()).orElseThrow().getStatus()).isEqualTo(OrderStatus.SHIPPED);

        shipmentApplicationService.applyShipmentCallback(cartOrder.getOrderId(), "PROCESSING", "GHN888999VN", "GHN", "Stale callback");
        assertThat(orderRepository.findById(cartOrder.getOrderId()).orElseThrow().getStatus()).isEqualTo(OrderStatus.SHIPPED);

        when(userWalletClientPort.creditSeller(eq(sellerId), any(), anyString(), anyString()))
                .thenReturn(WalletEscrowResult.success(sellerId, new BigDecimal("1468000"), cartOrder.getOrderNumber()));

        shipmentApplicationService.applyShipmentCallback(cartOrder.getOrderId(), "DELIVERED", "GHN888999VN", "GHN", "Giao thành công");
        shipmentApplicationService.applyShipmentCallback(cartOrder.getOrderId(), "DELIVERED", "GHN888999VN", "GHN", "Duplicate delivered callback");

        Order deliveredOrder = orderRepository.findById(cartOrder.getOrderId()).orElseThrow();
        assertThat(deliveredOrder.getStatus()).isEqualTo(OrderStatus.DELIVERED);
        assertThat(deliveredOrder.getCompletedAt()).isNotNull();
        verify(userWalletClientPort, times(1)).creditSeller(
                eq(sellerId),
                eq(new BigDecimal("1468000")),
                eq(cartOrder.getOrderNumber() + ":" + sellerId),
                anyString()
        );
    }

    private Order seedCartOrder(
            UUID buyerId,
            UUID sellerId,
            UUID checkoutId,
            UUID productId,
            UUID skuId,
            OrderStatus status,
            String paymentMethod
    ) {
        UUID orderId = UUID.randomUUID();
        String orderNumber = "ORD-20261125-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        Instant now = Instant.now();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber(orderNumber)
                .idempotencyKey("IDEMP-" + orderId)
                .source("CART")
                .checkoutId(checkoutId)
                .userId(buyerId)
                .status(status)
                .currency("VND")
                .subtotal(new BigDecimal("1468000"))
                .shippingFee(new BigDecimal("32000"))
                .taxAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .totalAmount(new BigDecimal("1500000"))
                .shippingAddress("{\"fullName\":\"Nguyen Van A\",\"phone\":\"0901234567\",\"street\":\"12 Nguyen Hue\",\"ward\":\"Phường Sài Gòn\",\"city\":\"Hồ Chí Minh\",\"country\":\"VN\"}")
                .carrierServiceCode("2")
                .paymentDeadlineAt(now.plus(15, ChronoUnit.MINUTES))
                .createdAt(now)
                .updatedAt(now)
                .items(new ArrayList<>())
                .build();
        OrderItem item = OrderItem.create(
                orderId, productId, skuId, sellerId,
                "Tai nghe Sony WH-1000XM5", "SKU-XM5", null, null,
                1, new BigDecimal("1468000"), BigDecimal.ZERO
        );
        order.addItem(item);
        Order saved = orderRepository.save(order);

        if (paymentMethod != null) {
            paymentRepository.save(Payment.builder()
                    .paymentId(UUID.randomUUID())
                    .orderId(orderId)
                    .provider(paymentMethod)
                    .method(paymentMethod)
                    .attemptNo(1)
                    .status("COD".equals(paymentMethod) ? PaymentStatus.PENDING : PaymentStatus.SUCCEEDED)
                    .amount(saved.getTotalAmount())
                    .currency("VND")
                    .providerRef(orderNumber + "_A1")
                    .idempotencyKey("PAY-" + orderNumber + "-A1")
                    .createdAt(now)
                    .updatedAt(now)
                    .build());
        }
        return saved;
    }

    // ------------------------------------------------------------------ helper & stateful constraint-enforcing repositories

    private static final class PaymentInitiationHelper {
        static void failAttempt(PaymentServiceImpl paymentService, StatefulPaymentRepository repo, UUID orderId, UUID buyerId, int expectedAttempt) {
            PaymentInitiateResponse res = paymentService.initiatePayment(
                    PaymentInitiateRequest.builder().orderId(orderId).provider(PaymentProvider.VNPAY).build(),
                    buyerId,
                    "127.0.0.1"
            );
            assertThat(res.getAttemptNo()).isEqualTo(expectedAttempt);
            Payment p = repo.findById(res.getPaymentId()).orElseThrow();
            p.setStatus(PaymentStatus.FAILED);
            repo.save(p);
        }
    }

    private static final class StatefulOrderRepository implements OrderRepository {
        private final Map<UUID, Order> store = new LinkedHashMap<>();

        @Override
        public Order save(Order order) {
            for (Order existing : store.values()) {
                if (!existing.getOrderId().equals(order.getOrderId())) {
                    if (order.getIdempotencyKey() != null && order.getIdempotencyKey().equals(existing.getIdempotencyKey())) {
                        throw new DataIntegrityViolationException("Duplicate order idempotency_key: " + order.getIdempotencyKey());
                    }
                    if (order.getAuctionId() != null && order.getAuctionId().equals(existing.getAuctionId())) {
                        throw new DataIntegrityViolationException("Duplicate order auction_id: " + order.getAuctionId());
                    }
                }
            }
            store.put(order.getOrderId(), order);
            return order;
        }

        @Override
        public Optional<Order> findById(UUID orderId) {
            return Optional.ofNullable(store.get(orderId));
        }

        @Override
        public Optional<Order> findByOrderNumber(String orderNumber) {
            return store.values().stream().filter(o -> Objects.equals(orderNumber, o.getOrderNumber())).findFirst();
        }

        @Override
        public Optional<Order> findByIdempotencyKey(String idempotencyKey) {
            return store.values().stream().filter(o -> Objects.equals(idempotencyKey, o.getIdempotencyKey())).findFirst();
        }

        @Override
        public Optional<Order> findByCheckoutId(UUID checkoutId) {
            return store.values().stream().filter(o -> Objects.equals(checkoutId, o.getCheckoutId())).findFirst();
        }

        @Override
        public Optional<Order> findByAuctionId(UUID auctionId) {
            return store.values().stream().filter(o -> Objects.equals(auctionId, o.getAuctionId())).findFirst();
        }

        long countByAuctionId(UUID auctionId) {
            return store.values().stream().filter(o -> Objects.equals(auctionId, o.getAuctionId())).count();
        }
    }

    private static final class StatefulPaymentRepository implements PaymentRepository {
        private final Map<UUID, Payment> store = new LinkedHashMap<>();

        @Override
        public Payment save(Payment payment) {
            if (payment.getAttemptNo() < 1 || payment.getAttemptNo() > 3) {
                throw new DataIntegrityViolationException("Violates ck_payment_attempt (1..3): " + payment.getAttemptNo());
            }
            for (Payment existing : store.values()) {
                if (!existing.getPaymentId().equals(payment.getPaymentId())) {
                    if (Objects.equals(existing.getOrderId(), payment.getOrderId())
                            && existing.getAttemptNo() == payment.getAttemptNo()) {
                        throw new DataIntegrityViolationException(
                                "Violates uq_payment_attempt(order_id, attempt_no): (" + payment.getOrderId() + ", " + payment.getAttemptNo() + ")");
                    }
                    if (payment.getIdempotencyKey() != null
                            && Objects.equals(existing.getIdempotencyKey(), payment.getIdempotencyKey())) {
                        throw new DataIntegrityViolationException("Duplicate payment idempotency_key: " + payment.getIdempotencyKey());
                    }
                }
            }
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
                    .filter(p -> Objects.equals(orderId, p.getOrderId()) && p.getAttemptNo() == attemptNo)
                    .findFirst();
        }

        @Override
        public Optional<Payment> findByProviderAndProviderRef(String provider, String providerRef) {
            return store.values().stream()
                    .filter(p -> Objects.equals(provider, p.getProvider()) && Objects.equals(providerRef, p.getProviderRef()))
                    .findFirst();
        }

        @Override
        public Optional<Payment> findLatestByOrderId(UUID orderId) {
            return store.values().stream()
                    .filter(p -> Objects.equals(orderId, p.getOrderId()))
                    .max(Comparator.comparingInt(Payment::getAttemptNo));
        }

        @Override
        public List<Payment> findAllByOrderId(UUID orderId) {
            return store.values().stream()
                    .filter(p -> Objects.equals(orderId, p.getOrderId()))
                    .sorted(Comparator.comparingInt(Payment::getAttemptNo))
                    .toList();
        }

        @Override
        public List<Payment> findLatestByOrderIds(Collection<UUID> orderIds) {
            return orderIds.stream()
                    .map(this::findLatestByOrderId)
                    .flatMap(Optional::stream)
                    .toList();
        }

        @Override
        public List<Payment> findPendingExpired(Instant threshold) {
            return store.values().stream()
                    .filter(p -> p.getStatus() == PaymentStatus.PENDING
                            && p.getExpiresAt() != null
                            && p.getExpiresAt().isBefore(threshold))
                    .toList();
        }
    }

    private static final class StatefulPaymentCallbackRepository implements PaymentCallbackRepository {
        private final Map<UUID, PaymentCallback> store = new LinkedHashMap<>();
        private final Set<String> uniqueEvents = new HashSet<>();

        @Override
        public PaymentCallback save(PaymentCallback callback) {
            if (callback.getProviderEventId() == null || callback.getProviderEventId().length() > 100) {
                throw new DataIntegrityViolationException("Invalid provider_event_id length");
            }
            String key = callback.getProvider() + "|" + callback.getProviderEventId();
            if (!store.containsKey(callback.getCallbackId()) && !uniqueEvents.add(key)) {
                throw new DataIntegrityViolationException("Violates uq_payment_callback_event: " + key);
            }
            store.put(callback.getCallbackId(), callback);
            return callback;
        }

        @Override
        public Optional<PaymentCallback> findById(UUID callbackId) {
            return Optional.ofNullable(store.get(callbackId));
        }

        @Override
        public Optional<PaymentCallback> findByProviderAndProviderEventId(String provider, String providerEventId) {
            return store.values().stream()
                    .filter(c -> Objects.equals(provider, c.getProvider()) && Objects.equals(providerEventId, c.getProviderEventId()))
                    .findFirst();
        }

        @Override
        public boolean existsByProviderAndProviderEventId(String provider, String providerEventId) {
            return uniqueEvents.contains(provider + "|" + providerEventId);
        }

        @Override
        public List<PaymentCallback> findUnprocessedForUpdate(int limit) {
            return List.of();
        }

        int count() {
            return store.size();
        }
    }

    private static final class StatefulInvoiceRepository implements InvoiceRepository {
        private final Map<UUID, Invoice> store = new LinkedHashMap<>();

        @Override
        public Invoice save(Invoice invoice) {
            for (Invoice existing : store.values()) {
                if (!existing.getInvoiceId().equals(invoice.getInvoiceId())
                        && Objects.equals(existing.getOrderId(), invoice.getOrderId())) {
                    throw new DataIntegrityViolationException("Duplicate invoice for order: " + invoice.getOrderId());
                }
            }
            store.put(invoice.getInvoiceId(), invoice);
            return invoice;
        }

        @Override
        public Optional<Invoice> findById(UUID invoiceId) {
            return Optional.ofNullable(store.get(invoiceId));
        }

        @Override
        public Optional<Invoice> findByOrderId(UUID orderId) {
            return store.values().stream().filter(i -> Objects.equals(orderId, i.getOrderId())).findFirst();
        }

        @Override
        public Optional<Invoice> findByInvoiceNumber(String invoiceNumber) {
            return store.values().stream().filter(i -> Objects.equals(invoiceNumber, i.getInvoiceNumber())).findFirst();
        }

        int count() {
            return store.size();
        }
    }

    private static final class StatefulOutboxRepository implements OutboxEventRepository {
        private final List<OutboxEvent> events = new ArrayList<>();

        @Override
        public OutboxEvent save(OutboxEvent outboxEvent) {
            events.add(outboxEvent);
            return outboxEvent;
        }

        @Override
        public Optional<OutboxEvent> findById(UUID id) {
            return events.stream().filter(e -> Objects.equals(id, e.getId())).findFirst();
        }

        @Override
        public List<OutboxEvent> findPendingEvents(int limit) {
            return events.stream().limit(limit).toList();
        }

        List<OutboxEvent> findAllByAggregateId(UUID aggregateId, String eventType) {
            return events.stream()
                    .filter(e -> Objects.equals(aggregateId, e.getAggregateId()) && Objects.equals(eventType, e.getEventType()))
                    .toList();
        }

        OutboxEvent findLatestByAggregateId(UUID aggregateId, String eventType) {
            List<OutboxEvent> matches = findAllByAggregateId(aggregateId, eventType);
            return matches.isEmpty() ? null : matches.get(matches.size() - 1);
        }
    }

    private static final class StatefulHistoryRepository implements OrderStatusHistoryRepository {
        private final List<OrderStatusHistory> histories = new ArrayList<>();

        @Override
        public OrderStatusHistory save(OrderStatusHistory history) {
            histories.add(history);
            return history;
        }

        @Override
        public List<OrderStatusHistory> findByOrderId(UUID orderId) {
            return histories.stream().filter(h -> Objects.equals(orderId, h.getOrderId())).toList();
        }
    }

    private static final class StatefulRefundRepository implements RefundRepository {
        private final List<Refund> refunds = new ArrayList<>();

        @Override
        public Refund save(Refund refund) {
            refunds.add(refund);
            return refund;
        }

        @Override
        public Optional<Refund> findById(UUID refundId) {
            return refunds.stream().filter(r -> Objects.equals(refundId, r.getRefundId())).findFirst();
        }

        @Override
        public List<Refund> findByPaymentId(UUID paymentId) {
            return refunds.stream().filter(r -> Objects.equals(paymentId, r.getPaymentId())).toList();
        }

        @Override
        public List<Refund> findByOrderId(UUID orderId) {
            return refunds.stream().filter(r -> Objects.equals(orderId, r.getOrderId())).toList();
        }

        @Override
        public List<Refund> findPendingRefunds(int limit) {
            return refunds.stream().limit(limit).toList();
        }
    }
}

