package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.ShippingQuoteResult;
import com.nexus.commerce.application.dto.request.CreateOrderRequest;
import com.nexus.commerce.application.dto.request.EnsureAuctionOrderRequest;
import com.nexus.commerce.application.dto.request.RequestOrderRefundRequest;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.dto.response.RefundOrderResponse;
import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.application.port.out.CheckoutRepositoryPort;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.application.port.out.UserWalletClientPort;
import com.nexus.commerce.application.port.out.WalletEscrowResult;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaRepository;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.*;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderApplicationServiceTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private CheckoutRepositoryPort checkoutRepositoryPort;

    @Mock
    private CartRepositoryPort cartRepositoryPort;

    @Mock
    private OrderStatusHistoryRepository orderStatusHistoryRepository;

    @Mock
    private FulfillmentClientPort fulfillmentClientPort;

    @Mock
    private PaymentApplicationService paymentApplicationService;

    @Mock
    private CheckoutExpirationHelper checkoutExpirationHelper;

    @Mock
    private TransactionTemplate transactionTemplate;

    @Mock
    private UserWalletClientPort userWalletClientPort;

    @Mock
    private DisputeJpaRepository disputeRepository;

    @InjectMocks
    private OrderApplicationService service;

    private UUID buyerId;
    private UUID checkoutId;
    private UUID cartId;
    private UUID productId;
    private UUID skuId;
    private UUID sellerId;

    @BeforeEach
    void setUp() {
        buyerId = UUID.randomUUID();
        checkoutId = UUID.randomUUID();
        cartId = UUID.randomUUID();
        productId = UUID.randomUUID();
        skuId = UUID.randomUUID();
        sellerId = UUID.randomUUID();

        service.setUserWalletClientPort(userWalletClientPort);
        service.setDisputeRepository(disputeRepository);

        lenient().when(transactionTemplate.execute(any())).thenAnswer(inv -> {
            TransactionCallback<?> callback = inv.getArgument(0);
            return callback.doInTransaction(null);
        });

        lenient().when(fulfillmentClientPort.getShippingQuote(any(), any(), any()))
                .thenReturn(new ShippingQuoteResult(BigDecimal.valueOf(25000), UUID.randomUUID(), "STANDARD", 3));
    }

    private Checkout createValidCheckout() {
        Checkout checkout = Checkout.createNew(
                cartId, buyerId, "idemp-ck-1", Instant.now().plus(15, ChronoUnit.MINUTES)
        );
        checkout.setCheckoutId(checkoutId);
        checkout.setStatus(CheckoutStatus.CONFIRMED);
        checkout.setShippingQuoteId("QUOTE-123");
        checkout.setCarrierCode("GHN");
        checkout.setCarrierServiceCode("STANDARD");
        checkout.setCarrierCost(BigDecimal.valueOf(25000));
        checkout.setEstimatedDeliveryAt(Instant.now().plus(3, ChronoUnit.DAYS));
        checkout.setShippingAddress("{\"street\":\"123 Nguyen Trai\"}");
        checkout.setShippingFee(BigDecimal.valueOf(25000));
        checkout.setSubtotal(BigDecimal.valueOf(300000));
        checkout.setTotalAmount(BigDecimal.valueOf(325000));

        CheckoutItem item = CheckoutItem.create(
                checkoutId, productId, skuId, sellerId, "Hi-Fi Headphones", "SKU-AUDIO-1", "Matte Black", 2, BigDecimal.valueOf(150000)
        );
        checkout.addItem(item);
        return checkout;
    }

    private Cart createActiveCart() {
        return new Cart(
                cartId, buyerId, null, CartStatus.ACTIVE, "VND",
                BigDecimal.valueOf(300000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.valueOf(300000), null, Instant.now(), Instant.now(), new ArrayList<>()
        );
    }

    @Test
    @DisplayName("placeOrder successfully creates order with VNPAY, reserves inventory and returns paymentUrl")
    void placeOrder_success() {
        Checkout checkout = createValidCheckout();
        Cart cart = createActiveCart();

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));
        when(paymentApplicationService.initiatePayment(any(), any(), any()))
                .thenReturn(PaymentSessionResult.builder()
                        .paymentUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?test=1")
                        .provider(PaymentProvider.VNPAY)
                        .providerRef("REF-123")
                        .expiresAt(Instant.now().plusSeconds(900))
                        .build());

        CreateOrderRequest request = new CreateOrderRequest(
                checkoutId, "ord-idemp-1", "{\"street\":\"123 Nguyễn Trãi\"}", "VNPAY", "Giao sáng"
        );

        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.checkoutId()).isEqualTo(checkoutId);
        assertThat(response.userId()).isEqualTo(buyerId);
        assertThat(response.source()).isEqualTo("CART");
        assertThat(response.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(response.currency()).isEqualTo("VND");
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(300000));
        assertThat(response.shippingFee()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(325000));
        assertThat(response.paymentUrl()).isEqualTo("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?test=1");
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).productName()).isEqualTo("Hi-Fi Headphones");
        assertThat(response.items().get(0).quantity()).isEqualTo(2);
        assertThat(response.items().get(0).unitPrice()).isEqualByComparingTo(BigDecimal.valueOf(150000));

        // Verify Order saved
        ArgumentCaptor<Order> orderCaptor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepository).save(orderCaptor.capture());
        Order savedOrder = orderCaptor.getValue();
        assertThat(savedOrder.getOrderNumber()).startsWith("ORD-");
        assertThat(savedOrder.getShippingQuoteId()).isEqualTo("QUOTE-123");
        assertThat(savedOrder.getCarrierCode()).isEqualTo("GHN");
        assertThat(savedOrder.getCarrierCost()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        verify(fulfillmentClientPort, never()).getShippingQuote(any(), any(), any());

        // Verify OrderStatusHistory saved
        ArgumentCaptor<OrderStatusHistory> histCaptor = ArgumentCaptor.forClass(OrderStatusHistory.class);
        verify(orderStatusHistoryRepository).save(histCaptor.capture());
        assertThat(histCaptor.getValue().getNewStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT.name());
        assertThat(histCaptor.getValue().getChangedBy()).isEqualTo(buyerId);

        // Verify Checkout marked COMPLETED
        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.COMPLETED);
        verify(checkoutRepositoryPort).save(checkout);

        // Verify Cart marked CONVERTED
        assertThat(cart.getStatus()).isEqualTo(CartStatus.CONVERTED);
        verify(cartRepositoryPort).save(cart);

        // Verify fulfillment reservation called
        verify(fulfillmentClientPort).reserveInventory(eq(checkoutId), isNull(), anyList(), eq("ord-idemp-1"));
    }

    @Test
    @DisplayName("placeOrder with COD creates order with PENDING_PAYMENT and null paymentUrl")
    void placeOrder_withCod_returnsOrderWithoutPaymentUrl() {
        Checkout checkout = createValidCheckout();
        Cart cart = createActiveCart();

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));

        CreateOrderRequest request = new CreateOrderRequest(
                checkoutId, "ord-idemp-cod", "{\"street\":\"123 Nguyễn Trãi\"}", "COD", "Thu tiền mặt khi nhận"
        );

        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(response.paymentUrl()).isNull();
        verify(paymentApplicationService, never()).initiatePayment(any(), any(), any());
    }

    @Test
    @DisplayName("placeOrder throws FORBIDDEN_BUYER_ONLY when buyerId is null")
    void placeOrder_nullBuyerId_throwsForbiddenBuyerOnly() {
        CreateOrderRequest request = new CreateOrderRequest(checkoutId, null, null, null, null);

        assertThatThrownBy(() -> service.placeOrder(null, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.FORBIDDEN_BUYER_ONLY);

        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder throws CHECKOUT_NOT_FOUND when request or checkoutId is null")
    void placeOrder_nullCheckoutId_throwsCheckoutNotFound() {
        assertThatThrownBy(() -> service.placeOrder(buyerId, null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_NOT_FOUND);

        CreateOrderRequest reqNoId = new CreateOrderRequest(null, null, null, null, null);
        assertThatThrownBy(() -> service.placeOrder(buyerId, reqNoId))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_NOT_FOUND);
    }

    @Test
    @DisplayName("placeOrder returns existing Order when idempotencyKey already exists for same buyer")
    void placeOrder_idempotencyKeyExists_sameBuyer_returnsExistingOrder() {
        Order existingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-20261103-EXIST")
                .checkoutId(checkoutId)
                .userId(buyerId)
                .source("CART")
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(100000))
                .totalAmount(BigDecimal.valueOf(100000))
                .items(new ArrayList<>())
                .build();

        when(orderRepository.findByIdempotencyKey("idemp-duplicate")).thenReturn(Optional.of(existingOrder));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "idemp-duplicate", null, null, null);

        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.orderId()).isEqualTo(existingOrder.getOrderId());
        assertThat(response.orderNumber()).isEqualTo("ORD-20261103-EXIST");
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder throws ORDER_IDEMPOTENCY_CONFLICT when idempotencyKey used by different buyer")
    void placeOrder_idempotencyKeyExists_differentBuyer_throwsConflict() {
        UUID otherBuyer = UUID.randomUUID();
        Order existingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-OTHER")
                .userId(otherBuyer)
                .build();

        when(orderRepository.findByIdempotencyKey("idemp-shared")).thenReturn(Optional.of(existingOrder));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "idemp-shared", null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT);

        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder returns existing Order when checkoutId already placed for same buyer")
    void placeOrder_checkoutAlreadyHasOrder_sameBuyer_returnsExistingOrder() {
        Order existingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-CHK-EXIST")
                .checkoutId(checkoutId)
                .userId(buyerId)
                .source("CART")
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(200000))
                .totalAmount(BigDecimal.valueOf(200000))
                .items(new ArrayList<>())
                .build();

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.of(existingOrder));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "idemp-fresh", null, null, null);

        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.orderId()).isEqualTo(existingOrder.getOrderId());
        verify(checkoutRepositoryPort, never()).findByIdWithLock(any());
    }

    @Test
    @DisplayName("placeOrder throws CHECKOUT_NOT_FOUND when checkout session does not exist")
    void placeOrder_checkoutNotFound_throwsCheckoutNotFound() {
        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.empty());

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, null, null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_NOT_FOUND);

        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder throws CHECKOUT_NOT_FOUND when checkout session does not belong to buyer")
    void placeOrder_checkoutNotBelongToBuyer_throwsCheckoutNotFound() {
        UUID otherBuyer = UUID.randomUUID();
        Checkout checkout = createValidCheckout();
        checkout.setUserId(otherBuyer);

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, null, null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_NOT_FOUND);
    }

    @Test
    @DisplayName("placeOrder marks expired checkout as EXPIRED and throws CHECKOUT_EXPIRED")
    void placeOrder_checkoutExpired_marksExpiredAndThrowsCheckoutExpired() {
        Checkout checkout = createValidCheckout();
        checkout.setExpiresAt(Instant.now().minus(5, ChronoUnit.MINUTES));

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, null, null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_EXPIRED);

        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.EXPIRED);
        verify(checkoutRepositoryPort).save(checkout);
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder pre-lock expired checkout marks EXPIRED in separate transaction")
    void placeOrder_preLockExpired_marksExpiredAndThrowsCheckoutExpired() {
        Checkout checkout = createValidCheckout();
        checkout.setExpiresAt(Instant.now().minus(10, ChronoUnit.MINUTES));

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findById(checkoutId)).thenReturn(Optional.of(checkout));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, null, null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_EXPIRED);

        verify(checkoutExpirationHelper).markExpiredInSeparateTransaction(checkoutId);
        verify(checkoutRepositoryPort, never()).findByIdWithLock(any());
    }

    @Test
    @DisplayName("placeOrder throws CHECKOUT_ALREADY_COMPLETED when checkout is already COMPLETED")
    void placeOrder_checkoutAlreadyCompleted_throwsCheckoutAlreadyCompleted() {
        Checkout checkout = createValidCheckout();
        checkout.setStatus(CheckoutStatus.COMPLETED);

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, null, null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_ALREADY_COMPLETED);

        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder throws CART_EMPTY when checkout has no items")
    void placeOrder_checkoutItemsEmpty_throwsCartEmpty() {
        Checkout checkout = Checkout.createNew(cartId, buyerId, "idemp-empty", Instant.now().plus(15, ChronoUnit.MINUTES));
        checkout.setCheckoutId(checkoutId);
        checkout.setStatus(CheckoutStatus.CONFIRMED);

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, null, null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CART_EMPTY);

        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder throws INVALID_PAYMENT_METHOD when payment method is unsupported")
    void placeOrder_invalidPaymentMethod_throwsInvalidPaymentMethod() {
        CreateOrderRequest request = new CreateOrderRequest(checkoutId, null, null, "BITCOIN", null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.INVALID_PAYMENT_METHOD);

        verify(fulfillmentClientPort, never()).reserveInventory(any(), any(), any(), any());
    }

    @Test
    @DisplayName("placeOrder throws INSUFFICIENT_STOCK when Fulfillment reservation is not active")
    void placeOrder_fulfillmentInsufficientStock_throwsInsufficientStock() {
        Checkout checkout = createValidCheckout();

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(null, "INSUFFICIENT_STOCK", null));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, null, null, "COD", null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.INSUFFICIENT_STOCK);

        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder handles unique constraint violation on idempotency and throws ORDER_IDEMPOTENCY_CONFLICT")
    void placeOrder_idempotencyUniqueConstraintViolation_throwsConflict() {
        Checkout checkout = createValidCheckout();

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));
        when(orderRepository.save(any(Order.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique constraint \"uq_orders_idempotency\""));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "race-idemp", null, "COD", null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT);

        verify(fulfillmentClientPort).releaseReservation(any(), eq("race-idemp"));
    }

    @Test
    @DisplayName("placeOrder handles unique constraint violation on checkout_id and throws ORDER_IDEMPOTENCY_CONFLICT")
    void placeOrder_checkoutUniqueConstraintViolation_throwsConflict() {
        Checkout checkout = createValidCheckout();

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));
        when(orderRepository.save(any(Order.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique index \"ux_orders_checkout\""));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "race-chk", null, "COD", null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT);

        verify(fulfillmentClientPort).releaseReservation(any(), eq("race-chk"));
    }

    @Test
    @DisplayName("placeOrder throws CHECKOUT_NOT_CONFIRMED when checkout is in STARTED status")
    void placeOrder_checkoutInStartedStatus_throwsCheckoutNotConfirmed() {
        Checkout checkout = createValidCheckout();
        checkout.setStatus(CheckoutStatus.STARTED);

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "test-started", null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_NOT_CONFIRMED);

        verify(fulfillmentClientPort, never()).getShippingQuote(any(), any(), any());
        verify(fulfillmentClientPort, never()).reserveInventory(any(), any(), any(), any());
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder throws SHIPPING_FEE_NOT_CONFIRMED when checkout has null shipping fee")
    void placeOrder_missingShippingFee_throwsShippingFeeNotConfirmed() {
        Checkout checkout = createValidCheckout();
        checkout.setShippingFee(null);

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "test-ship-fee-null", null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.SHIPPING_FEE_NOT_CONFIRMED);

        verify(fulfillmentClientPort, never()).reserveInventory(any(), any(), any(), any());
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder throws CHECKOUT_NOT_CONFIRMED when shipping address is missing")
    void placeOrder_missingShippingAddress_throwsCheckoutNotConfirmed() {
        Checkout checkout = createValidCheckout();
        checkout.setShippingAddress(null);

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "test-ship-addr-null", null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_NOT_CONFIRMED);

        verify(fulfillmentClientPort, never()).reserveInventory(any(), any(), any(), any());
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder on completed checkout past expiresAt does not mark expired and throws CHECKOUT_ALREADY_COMPLETED")
    void placeOrder_completedCheckoutPastExpiresAt_doesNotMarkExpired() {
        Checkout checkout = createValidCheckout();
        checkout.setStatus(CheckoutStatus.COMPLETED);
        checkout.setExpiresAt(Instant.now().minus(1, ChronoUnit.DAYS));

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findById(checkoutId)).thenReturn(Optional.of(checkout));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "test-completed-past", null, null, null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_ALREADY_COMPLETED);

        verify(checkoutExpirationHelper, never()).markExpiredInSeparateTransaction(any());
        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.COMPLETED);
    }

    @Test
    @DisplayName("placeOrder replay of completed order returns existing order without expiring or re-validating shipping")
    void placeOrder_replayCompletedOrder_returnsExistingOrderWithoutExpiring() {
        Order existingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-REPLAY-COMPLETED")
                .checkoutId(checkoutId)
                .userId(buyerId)
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(300000))
                .totalAmount(BigDecimal.valueOf(325000))
                .items(new ArrayList<>())
                .build();

        when(orderRepository.findByIdempotencyKey("idemp-replay-completed")).thenReturn(Optional.of(existingOrder));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "idemp-replay-completed", null, null, null);

        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.orderId()).isEqualTo(existingOrder.getOrderId());
        verify(checkoutRepositoryPort, never()).findById(any());
        verify(checkoutRepositoryPort, never()).findByIdWithLock(any());
        verify(fulfillmentClientPort, never()).getShippingQuote(any(), any(), any());
    }

    @Test
    @DisplayName("placeOrder saves order and commits before payment gateway session is initiated")
    void placeOrder_orderTransactionCommitsBeforePaymentInitiation() {
        Checkout checkout = createValidCheckout();
        Cart cart = createActiveCart();

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));
        when(paymentApplicationService.initiatePayment(any(), any(), any()))
                .thenReturn(PaymentSessionResult.builder()
                        .paymentUrl("https://sandbox.vnpayment.vn/test")
                        .provider(PaymentProvider.VNPAY)
                        .providerRef("REF-ORDER-TEST")
                        .expiresAt(Instant.now().plusSeconds(900))
                        .build());

        CreateOrderRequest request = new CreateOrderRequest(
                checkoutId, "ord-seq-test", "{\"city\":\"Hanoi\"}", "VNPAY", null
        );

        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.paymentUrl()).isEqualTo("https://sandbox.vnpayment.vn/test");

        // Verify transactionTemplate was executed to persist order before payment gateway was called
        verify(transactionTemplate).execute(any());
        verify(paymentApplicationService).initiatePayment(any(), any(), eq("VNPAY"));
    }

    @Test
    @DisplayName("placeOrder when payment initiation fails still preserves persisted order for retry")
    void placeOrder_paymentInitiationFails_orderStillSavedForRetry() {
        Checkout checkout = createValidCheckout();
        Cart cart = createActiveCart();

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));
        when(paymentApplicationService.initiatePayment(any(), any(), any()))
                .thenThrow(new RuntimeException("VNPay network timeout"));

        CreateOrderRequest request = new CreateOrderRequest(
                checkoutId, "ord-pay-fail-1", "{\"city\":\"Hanoi\"}", "VNPAY", null
        );

        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(response.paymentUrl()).isNull();
        verify(orderRepository).save(any(Order.class));
    }

    @Test
    @DisplayName("placeOrder replay for online order returns active paymentUrl")
    void placeOrder_replayOnlineOrder_returnsValidPaymentUrl() {
        Order existingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-REPLAY-ONLINE")
                .checkoutId(checkoutId)
                .userId(buyerId)
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(300000))
                .totalAmount(BigDecimal.valueOf(325000))
                .items(new ArrayList<>())
                .build();

        when(orderRepository.findByIdempotencyKey("idemp-replay-online")).thenReturn(Optional.of(existingOrder));
        when(paymentApplicationService.initiatePayment(eq(existingOrder), any(), eq("VNPAY")))
                .thenReturn(PaymentSessionResult.builder()
                        .paymentUrl("https://sandbox.vnpayment.vn/reused-session")
                        .provider(PaymentProvider.VNPAY)
                        .providerRef("REF-REUSED")
                        .expiresAt(Instant.now().plusSeconds(600))
                        .build());

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "idemp-replay-online", null, "VNPAY", null);

        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.orderId()).isEqualTo(existingOrder.getOrderId());
        assertThat(response.paymentUrl()).isEqualTo("https://sandbox.vnpayment.vn/reused-session");
        verify(paymentApplicationService).initiatePayment(eq(existingOrder), any(), eq("VNPAY"));
    }

    @Test
    @DisplayName("placeOrder replay with same idempotency key for different checkout throws ORDER_IDEMPOTENCY_CONFLICT")
    void placeOrder_replayDifferentCheckoutWithSameIdempotency_throwsConflict() {
        UUID otherCheckoutId = UUID.randomUUID();
        Order existingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-ORIGINAL")
                .checkoutId(checkoutId)
                .userId(buyerId)
                .status(OrderStatus.PENDING_PAYMENT)
                .build();

        when(orderRepository.findByIdempotencyKey("shared-key")).thenReturn(Optional.of(existingOrder));

        CreateOrderRequest request = new CreateOrderRequest(otherCheckoutId, "shared-key", null, "COD", null);

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT);
    }

    @Test
    @DisplayName("placeOrder obeys TD-12 fixed shipping price: never re-quotes Fulfillment and snapshots confirmed shipping")
    void placeOrder_confirmedShippingPriceIsFixed_neverReQuotesFulfillment() {
        Checkout checkout = createValidCheckout();
        checkout.setShippingFee(BigDecimal.valueOf(25000));
        checkout.setCarrierCost(BigDecimal.valueOf(25000));
        checkout.setShippingQuoteId("QUOTE-FIXED-123");

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));

        CreateOrderRequest request = new CreateOrderRequest(checkoutId, "fixed-quote-idemp", null, "COD", null);

        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.shippingFee()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(325000));
        verify(fulfillmentClientPort, never()).getShippingQuote(any(), any(), any());
        ArgumentCaptor<Order> orderCaptor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepository).save(orderCaptor.capture());
        Order placedOrder = orderCaptor.getValue();
        assertThat(placedOrder.getShippingFee()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        assertThat(placedOrder.getCarrierCost()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        assertThat(placedOrder.getShippingQuoteId()).isEqualTo("QUOTE-FIXED-123");
        assertThat(placedOrder.getCarrierCode()).isEqualTo("GHN");
    }

    @Test
    @DisplayName("placeOrder regression: when losing concurrent request receives shared reservationId, it must NOT release the winning order's reservation")
    void placeOrder_concurrentSameCheckoutSharedReservationId_losingRequestDoesNotReleaseSharedReservation() {
        UUID sharedReservationId = UUID.randomUUID();

        Checkout confirmedCheckout = createValidCheckout();

        Checkout completedCheckout = createValidCheckout();
        completedCheckout.setStatus(CheckoutStatus.COMPLETED);
        completedCheckout.setInventoryReservationRef(sharedReservationId.toString());

        Order existingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-WINNER-01")
                .idempotencyKey("winning-idemp")
                .source("CART")
                .checkoutId(checkoutId)
                .userId(buyerId)
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(300000))
                .shippingFee(BigDecimal.valueOf(25000))
                .totalAmount(BigDecimal.valueOf(325000))
                .items(new ArrayList<>())
                .build();

        // Losing request arrives with its own idempotency key
        when(orderRepository.findByIdempotencyKey("losing-idemp")).thenReturn(Optional.empty());
        // Before lock check returns empty, but after-lock check finds winning order
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty(), Optional.of(existingOrder));
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(completedCheckout));
        when(checkoutRepositoryPort.findById(checkoutId))
                .thenReturn(Optional.of(confirmedCheckout), Optional.of(confirmedCheckout), Optional.of(completedCheckout));
        // Fulfillment returns the SHARED reservationId for the same checkout
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(sharedReservationId, "ACTIVE", Instant.now().plusSeconds(900)));

        CreateOrderRequest losingRequest = new CreateOrderRequest(checkoutId, "losing-idemp", null, "COD", null);

        OrderResponse response = service.placeOrder(buyerId, losingRequest);

        assertThat(response).isNotNull();
        assertThat(response.orderId()).isEqualTo(existingOrder.getOrderId());
        // CRUCIAL: Losing thread must NOT release shared reservation of winning order!
        verify(fulfillmentClientPort, never()).releaseReservation(eq(sharedReservationId), any());
    }

    @Test
    @DisplayName("placeOrder regression: when losing concurrent request receives distinct orphan reservationId, it must release its orphan reservation")
    void placeOrder_concurrentSameCheckoutDistinctReservationId_losingRequestReleasesOrphanReservation() {
        UUID winningReservationId = UUID.randomUUID();
        UUID orphanReservationId = UUID.randomUUID();

        Checkout confirmedCheckout = createValidCheckout();

        Checkout completedCheckout = createValidCheckout();
        completedCheckout.setStatus(CheckoutStatus.COMPLETED);
        completedCheckout.setInventoryReservationRef(winningReservationId.toString());

        Order existingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-WINNER-02")
                .idempotencyKey("winning-idemp-2")
                .source("CART")
                .checkoutId(checkoutId)
                .userId(buyerId)
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(300000))
                .shippingFee(BigDecimal.valueOf(25000))
                .totalAmount(BigDecimal.valueOf(325000))
                .items(new ArrayList<>())
                .build();

        when(orderRepository.findByIdempotencyKey("distinct-losing-idemp")).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty(), Optional.of(existingOrder));
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(completedCheckout));
        when(checkoutRepositoryPort.findById(checkoutId))
                .thenReturn(Optional.of(confirmedCheckout), Optional.of(confirmedCheckout), Optional.of(completedCheckout));
        // Fulfillment returns a DISTINCT orphan reservationId for this losing request
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(orphanReservationId, "ACTIVE", Instant.now().plusSeconds(900)));

        CreateOrderRequest losingRequest = new CreateOrderRequest(checkoutId, "distinct-losing-idemp", null, "COD", null);

        OrderResponse response = service.placeOrder(buyerId, losingRequest);

        assertThat(response).isNotNull();
        assertThat(response.orderId()).isEqualTo(existingOrder.getOrderId());
        // Losing thread MUST release its orphan reservation, but NEVER touch winningReservationId
        verify(fulfillmentClientPort).releaseReservation(eq(orphanReservationId), eq("distinct-losing-idemp"));
        verify(fulfillmentClientPort, never()).releaseReservation(eq(winningReservationId), any());
    }

    @Test
    @DisplayName("Seller can confirm a PAID order successfully")
    void sellerCanConfirmPaidOrderSuccessfully() {
        UUID sellerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        OrderItem item = OrderItem.builder()
                .orderItemId(UUID.randomUUID())
                .orderId(orderId)
                .sellerId(sellerId)
                .productName("Sony Headphones")
                .quantity(1)
                .unitPrice(BigDecimal.valueOf(500000))
                .subtotal(BigDecimal.valueOf(500000))
                .build();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-12345")
                .status(OrderStatus.PAID)
                .items(List.of(item))
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        OrderResponse res = service.updateSellerOrderStatus(sellerId, orderId.toString(), "CONFIRMED", "Seller confirmed packaging");

        assertThat(res).isNotNull();
        assertThat(res.status()).isEqualTo(OrderStatus.CONFIRMED);
        assertThat(res.statusLabel()).isEqualTo("Đã xác nhận – chờ tạo vận đơn");
        verify(orderStatusHistoryRepository).save(argThat(h ->
                "SELLER".equals(h.getActorRole()) && "CONFIRMED".equals(h.getNewStatus())));
    }

    @Test
    @DisplayName("Seller cannot transition directly to SHIPPED")
    void sellerCannotTransitionPaidToShipped() {
        UUID sellerId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        OrderItem item = OrderItem.builder()
                .orderItemId(UUID.randomUUID())
                .orderId(orderId)
                .sellerId(sellerId)
                .build();
        Order order = Order.builder()
                .orderId(orderId)
                .status(OrderStatus.PAID)
                .items(List.of(item))
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));

        assertThatThrownBy(() -> service.updateSellerOrderStatus(sellerId, orderId.toString(), "SHIPPED", "Hand over"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Người bán không thể chuyển trạng thái");
    }

    @Test
    @DisplayName("Admin can override status to DELIVERED and locks GHN sync")
    void adminCanOverrideStatusToDeliveredAndLocksGHNSync() {
        UUID adminId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-99999")
                .status(OrderStatus.PROCESSING)
                .items(List.of())
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        OrderResponse res = service.updateAdminOrderStatus(adminId, orderId.toString(), "DELIVERED", "Arbitration confirmed receipt", false);

        assertThat(res).isNotNull();
        assertThat(res.status()).isEqualTo(OrderStatus.DELIVERED);
        assertThat(res.statusLabel()).isEqualTo("Đã giao thành công");
        assertThat(res.statusLockedByAdmin()).isTrue();
        assertThat(res.completedAt()).isNotNull();

        verify(orderStatusHistoryRepository).save(argThat(h ->
                "ADMIN".equals(h.getActorRole()) && "DELIVERED".equals(h.getNewStatus()) && h.getNote().contains("Arbitration")));
    }

    @Test
    @DisplayName("Admin succeeds when reason note is blank (optional)")
    void adminSucceedsWhenReasonIsBlank() {
        UUID adminId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .status(OrderStatus.PROCESSING)
                .items(List.of())
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        OrderResponse res = service.updateAdminOrderStatus(adminId, orderId.toString(), "DELIVERED", "   ", false);

        assertThat(res.status()).isEqualTo(OrderStatus.DELIVERED);
        verify(orderStatusHistoryRepository).save(argThat(h ->
                "ADMIN".equals(h.getActorRole()) && "DELIVERED".equals(h.getNewStatus()) && h.getNote() == null));
    }

    @Test
    @DisplayName("Admin can resume carrier sync")
    void adminCanResumeCarrierSync() {
        UUID adminId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .status(OrderStatus.PROCESSING)
                .statusLockedByAdmin(true)
                .items(List.of())
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        OrderResponse res = service.updateAdminOrderStatus(adminId, orderId.toString(), "SHIPPED", "Carrier picked up after dispute resolved", true);

        assertThat(res.statusLockedByAdmin()).isFalse();
    }

    @Test
    @DisplayName("placeOrder on selective checkout removes ONLY purchased item A and keeps unselected item B in ACTIVE cart")
    void placeOrder_partialSelectiveCheckout_removesOnlyPurchasedItemAndKeepsCartActive() {
        Checkout checkout = createValidCheckout(); // contains item (productId, skuId, qty 2 @ 150000)

        UUID otherProductId = UUID.randomUUID();
        UUID otherSkuId = UUID.randomUUID();
        Cart cart = new Cart(
                cartId, buyerId, null, CartStatus.ACTIVE, "VND",
                BigDecimal.valueOf(900000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.valueOf(900000), null, Instant.now(), Instant.now(), new ArrayList<>()
        );
        CartItem purchasedItemInCart = cart.addItem(productId, skuId, sellerId, 2, BigDecimal.valueOf(150000));
        CartItem unselectedItemInCart = cart.addItem(otherProductId, otherSkuId, sellerId, 3, BigDecimal.valueOf(200000));

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));

        CreateOrderRequest request = new CreateOrderRequest(
                checkoutId, "ord-selective-partial", "{\"street\":\"123 Nguyen Trai\"}", "COD", null
        );
        OrderResponse response = service.placeOrder(buyerId, request);

        assertThat(response).isNotNull();
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).productId()).isEqualTo(productId);

        // Only purchased item A deleted; unselected item B (qty 3) stays in ACTIVE cart with recalculated subtotal
        verify(cartRepositoryPort).deleteCartItem(purchasedItemInCart.getCartItemId());
        verify(cartRepositoryPort, never()).deleteCartItem(unselectedItemInCart.getCartItemId());
        assertThat(cart.getStatus()).isEqualTo(CartStatus.ACTIVE);
        assertThat(cart.getItems()).hasSize(1);
        assertThat(cart.getItems().get(0).getCartItemId()).isEqualTo(unselectedItemInCart.getCartItemId());
        assertThat(cart.getItems().get(0).getQuantity()).isEqualTo(3);
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(600000));
        verify(cartRepositoryPort).save(cart);
    }

    @Test
    @DisplayName("placeOrder failure during inventory reservation keeps cart and all items untouched")
    void placeOrder_inventoryFailure_keepsCartAndAllItemsIntact() {
        Checkout checkout = createValidCheckout();
        Cart cart = createActiveCart();
        CartItem cartItem = cart.addItem(productId, skuId, sellerId, 2, BigDecimal.valueOf(150000));

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.INSUFFICIENT_STOCK));

        CreateOrderRequest request = new CreateOrderRequest(
                checkoutId, "ord-fail-inv", "{\"street\":\"123 Nguyen Trai\"}", "COD", null
        );

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.INSUFFICIENT_STOCK);

        assertThat(cart.getStatus()).isEqualTo(CartStatus.ACTIVE);
        assertThat(cart.getItems()).hasSize(1);
        assertThat(cart.getItems().get(0).getCartItemId()).isEqualTo(cartItem.getCartItemId());
        verify(cartRepositoryPort, never()).deleteCartItem(any());
        verify(cartRepositoryPort, never()).save(any());
    }

    @Test
    @DisplayName("placeOrder rejects stale checkout when buyer increased cart item quantity after checkout snapshot")
    void placeOrder_cartQuantityIncreasedAfterCheckout_rejectsStaleCheckoutAndPreservesCart() {
        Checkout checkout = createValidCheckout(); // snapshot has qty 2
        Cart cart = createActiveCart();
        CartItem modifiedCartItem = cart.addItem(productId, skuId, sellerId, 5, BigDecimal.valueOf(150000));
        UUID reservationId = UUID.randomUUID();

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findById(checkoutId)).thenReturn(Optional.of(checkout));
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(reservationId, "ACTIVE", Instant.now().plusSeconds(900)));

        CreateOrderRequest request = new CreateOrderRequest(
                checkoutId, "ord-stale-qty", "{\"street\":\"123 Nguyen Trai\"}", "COD", null
        );

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CHECKOUT_EXPIRED);

        assertThat(modifiedCartItem.getQuantity()).isEqualTo(5);
        verify(fulfillmentClientPort).releaseReservation(eq(reservationId), eq("ord-stale-qty"));
        verify(orderRepository, never()).save(any());
        verify(cartRepositoryPort, never()).deleteCartItem(any());
    }

    @Test
    @DisplayName("placeOrder multi-seller + multi-SKU removes only purchased SKU and passes exact Order total to VNPAY")
    void placeOrder_multiSellerAndTwoSkusSameProduct_removesOnlyPurchasedSku() {
        Checkout checkout = createValidCheckout(); // buys productId + skuId (qty 2 @ 150000, shipping 25000 => 325000)

        UUID secondSkuSameProduct = UUID.randomUUID();
        UUID secondSellerId = UUID.randomUUID();
        UUID secondSellerProductId = UUID.randomUUID();
        UUID secondSellerSkuId = UUID.randomUUID();

        Cart cart = new Cart(
                cartId, buyerId, null, CartStatus.ACTIVE, "VND",
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, null, Instant.now(), Instant.now(), new ArrayList<>()
        );
        CartItem boughtSku = cart.addItem(productId, skuId, sellerId, 2, BigDecimal.valueOf(150000));
        CartItem keptSecondSku = cart.addItem(productId, secondSkuSameProduct, sellerId, 1, BigDecimal.valueOf(180000));
        CartItem keptOtherSeller = cart.addItem(secondSellerProductId, secondSellerSkuId, secondSellerId, 2, BigDecimal.valueOf(250000));

        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findById(checkoutId)).thenReturn(Optional.of(checkout));
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));
        when(paymentApplicationService.initiatePayment(any(), any(), any()))
                .thenReturn(PaymentSessionResult.builder()
                        .paymentUrl("https://sandbox.vnpayment.vn/pay")
                        .provider(PaymentProvider.VNPAY)
                        .providerRef("REF-MULTI-1")
                        .expiresAt(Instant.now().plusSeconds(900))
                        .build());

        OrderResponse res = service.placeOrder(
                buyerId, new CreateOrderRequest(checkoutId, "ord-multi-sku", "{\"street\":\"123 Le Loi\"}", "VNPAY", null)
        );

        assertThat(res.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(325000));
        verify(paymentApplicationService).initiatePayment(
                argThat(order -> order.getTotalAmount().compareTo(BigDecimal.valueOf(325000)) == 0
                        && order.getItems().size() == 1
                        && order.getItems().get(0).getSkuId().equals(skuId)),
                any(),
                eq("VNPAY")
        );
        verify(cartRepositoryPort).deleteCartItem(boughtSku.getCartItemId());
        verify(cartRepositoryPort, never()).deleteCartItem(keptSecondSku.getCartItemId());
        verify(cartRepositoryPort, never()).deleteCartItem(keptOtherSeller.getCartItemId());
        assertThat(cart.getStatus()).isEqualTo(CartStatus.ACTIVE);
        assertThat(cart.getCartCount()).isEqualTo(2);
    }

    @Test
    @DisplayName("placeOrder with WALLET payment debits buyer wallet and marks order PAID")
    void placeOrder_withWalletPayment_success() {
        Checkout checkout = createValidCheckout();
        Cart cart = createActiveCart();
        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            if (o.getOrderId() == null) {
                o.setOrderId(UUID.randomUUID());
            }
            return o;
        });
        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));

        when(userWalletClientPort.debitBuyer(eq(buyerId), any(BigDecimal.class), anyString(), anyString()))
                .thenReturn(WalletEscrowResult.success(buyerId, BigDecimal.valueOf(325000), "ORD-wallet"));

        CreateOrderRequest request = new CreateOrderRequest(
                checkoutId, "ord-wallet-1", "{\"street\":\"123 Le Loi\"}", "WALLET", null
        );

        OrderResponse res = service.placeOrder(buyerId, request);

        assertThat(res.status()).isEqualTo(OrderStatus.PAID);
        verify(userWalletClientPort).debitBuyer(eq(buyerId), any(BigDecimal.class), anyString(), anyString());
        verify(fulfillmentClientPort).commitReservation(any(), any(), any());
        verifyNoInteractions(paymentApplicationService);
    }

    @Test
    @DisplayName("placeOrder with WALLET fails when debitBuyer throws insufficient balance")
    void placeOrder_withWalletPayment_insufficientBalance_throwsException() {
        Checkout checkout = createValidCheckout();
        Cart cart = createActiveCart();
        when(orderRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(orderRepository.findByCheckoutId(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepositoryPort.findByIdWithLock(checkoutId)).thenReturn(Optional.of(checkout));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            if (o.getOrderId() == null) {
                o.setOrderId(UUID.randomUUID());
            }
            return o;
        });
        when(cartRepositoryPort.findByIdWithLock(cartId)).thenReturn(Optional.of(cart));
        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));

        when(userWalletClientPort.debitBuyer(eq(buyerId), any(BigDecimal.class), anyString(), anyString()))
                .thenThrow(new BusinessException(CommerceErrorCode.INSUFFICIENT_WALLET_BALANCE, "Số dư ví không đủ để thanh toán"));

        CreateOrderRequest request = new CreateOrderRequest(
                checkoutId, "ord-wallet-fail", "{\"street\":\"123 Le Loi\"}", "WALLET", null
        );

        assertThatThrownBy(() -> service.placeOrder(buyerId, request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Số dư ví không đủ");
    }

    @Test
    @DisplayName("requestOrderRefund creates dispute case and locks order status")
    void requestOrderRefund_success() {
        UUID orderId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-20261103-DELIV")
                .userId(buyerId)
                .status(OrderStatus.DELIVERED)
                .totalAmount(BigDecimal.valueOf(325000))
                .items(List.of(OrderItem.builder()
                        .orderItemId(UUID.randomUUID())
                        .orderId(orderId)
                        .productId(productId)
                        .skuId(skuId)
                        .sellerId(sellerId)
                        .productName("Mechanical Keyboard")
                        .subtotal(BigDecimal.valueOf(300000))
                        .build()))
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(disputeRepository.findByOrderId(orderId)).thenReturn(Optional.empty());
        when(disputeRepository.save(any(DisputeJpaEntity.class))).thenAnswer(inv -> {
            DisputeJpaEntity d = inv.getArgument(0);
            d.setDisputeId(UUID.randomUUID());
            return d;
        });
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        RequestOrderRefundRequest request = new RequestOrderRefundRequest(
                "Sản phẩm lỗi kỹ thuật",
                "Phím space không nảy",
                "NEXUS_ESCROW_WALLET",
                List.of(),
                null,
                List.of("https://example.com/photo.jpg")
        );

        RefundOrderResponse response = service.requestOrderRefund(buyerId, orderId.toString(), request);

        assertThat(response).isNotNull();
        assertThat(response.orderId()).isEqualTo(orderId);
        assertThat(response.ticketId()).startsWith("DSP-");
        assertThat(order.isStatusLockedByAdmin()).isTrue();
        verify(disputeRepository).save(any(DisputeJpaEntity.class));
        verify(orderStatusHistoryRepository).save(any(OrderStatusHistory.class));
    }

    @Test
    @DisplayName("requestOrderRefund fails if order is not delivered or completed")
    void requestOrderRefund_ineligibleStatus_throwsException() {
        UUID orderId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-20261103-PEND")
                .userId(buyerId)
                .status(OrderStatus.PENDING_PAYMENT)
                .totalAmount(BigDecimal.valueOf(325000))
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));

        RequestOrderRefundRequest request = new RequestOrderRefundRequest(
                "Hủy", "Muốn hủy", "NEXUS_ESCROW_WALLET", List.of(), null, List.of()
        );

        assertThatThrownBy(() -> service.requestOrderRefund(buyerId, orderId.toString(), request))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("disburseOrderToSeller credits seller wallet for delivered order")
    void disburseOrderToSeller_creditsSellerWallet() {
        UUID orderId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-999")
                .status(OrderStatus.DELIVERED)
                .totalAmount(BigDecimal.valueOf(500000))
                .items(List.of(OrderItem.builder()
                        .orderItemId(UUID.randomUUID())
                        .sellerId(sellerId)
                        .subtotal(BigDecimal.valueOf(500000))
                        .build()))
                .build();

        service.disburseOrderToSeller(order);

        verify(userWalletClientPort).creditSeller(
                eq(sellerId),
                eq(BigDecimal.valueOf(500000)),
                eq("ORD-999:" + sellerId),
                anyString()
        );
    }

    @Test
    @DisplayName("refundOrderToBuyer refunds buyer wallet for refunded order")
    void refundOrderToBuyer_refundsBuyerWallet() {
        UUID orderId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-888")
                .userId(buyerId)
                .status(OrderStatus.REFUNDED)
                .totalAmount(BigDecimal.valueOf(450000))
                .build();

        service.refundOrderToBuyer(order, "Hàng hỏng hoàn trả");

        verify(userWalletClientPort).refundBuyer(
                eq(buyerId),
                eq(BigDecimal.valueOf(450000)),
                eq("ORD-888"),
                eq("Hàng hỏng hoàn trả")
        );
    }

    @Test
    @DisplayName("updateAdminOrderStatus to DELIVERED triggers seller escrow disbursement")
    void updateAdminOrderStatus_delivered_triggersDisburse() {
        UUID orderId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-777")
                .status(OrderStatus.PROCESSING)
                .totalAmount(BigDecimal.valueOf(600000))
                .items(List.of(OrderItem.builder()
                        .orderItemId(UUID.randomUUID())
                        .sellerId(sellerId)
                        .subtotal(BigDecimal.valueOf(600000))
                        .build()))
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        service.updateAdminOrderStatus(adminId, orderId.toString(), "DELIVERED", "Admin delivered override", false);

        assertThat(order.getStatus()).isEqualTo(OrderStatus.DELIVERED);
        verify(userWalletClientPort).creditSeller(eq(sellerId), eq(BigDecimal.valueOf(600000)), anyString(), anyString());
    }

    @Test
    @DisplayName("updateAdminOrderStatus to REFUNDED triggers buyer wallet refund")
    void updateAdminOrderStatus_refunded_triggersRefund() {
        UUID orderId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-666")
                .userId(buyerId)
                .status(OrderStatus.DELIVERED)
                .totalAmount(BigDecimal.valueOf(700000))
                .build();

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        service.updateAdminOrderStatus(adminId, orderId.toString(), "REFUNDED", "Admin refund override", false);

        assertThat(order.getStatus()).isEqualTo(OrderStatus.REFUNDED);
        verify(userWalletClientPort).refundBuyer(eq(buyerId), eq(BigDecimal.valueOf(700000)), eq("ORD-666"), anyString());
    }

    @Test
    @DisplayName("ensureAuctionOrder creates PENDING_PAYMENT auction order with paymentUrl when absent")
    void ensureAuctionOrder_createsAndReturnsPaymentUrl() {
        UUID auctionId = UUID.randomUUID();
        EnsureAuctionOrderRequest req = new EnsureAuctionOrderRequest(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Wireless Noise Cancelling Earbuds",
                "https://img.example.com/earbuds.jpg",
                BigDecimal.valueOf(3600000),
                Instant.now().plus(24, ChronoUnit.HOURS)
        );

        when(orderRepository.findByAuctionId(auctionId)).thenReturn(Optional.empty());
        when(orderRepository.findByIdempotencyKey("AUCTION-" + auctionId)).thenReturn(Optional.empty());
        when(orderRepository.findByOrderNumber(anyString())).thenReturn(Optional.empty());
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(paymentApplicationService.initiatePayment(any(Order.class), anyString(), eq("VNPAY")))
                .thenReturn(PaymentSessionResult.builder()
                        .provider(PaymentProvider.VNPAY)
                        .providerRef("ORD-AUC_A1")
                        .paymentUrl("https://sandbox.vnpayment.vn/pay?ref=auc")
                        .build());

        OrderResponse res = service.ensureAuctionOrder(buyerId, req, "127.0.0.1");

        assertThat(res.auctionId()).isEqualTo(auctionId);
        assertThat(res.source()).isEqualTo("AUCTION");
        assertThat(res.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(res.paymentUrl()).isEqualTo("https://sandbox.vnpayment.vn/pay?ref=auc");
    }

    @Test
    @DisplayName("SCRUM-226: ensureAuctionOrder automatically populates default shippingAddress and receiver from user-service")
    void ensureAuctionOrder_whenUserHasDefaultAddress_populatesShippingAddressAndReceiver() {
        UUID auctionId = UUID.randomUUID();
        UUID addressId = UUID.randomUUID();
        var addressClient = mock(com.nexus.commerce.application.port.out.UserAddressClientPort.class);
        service.setUserAddressClientPort(addressClient);

        when(addressClient.getDefaultUserAddress(buyerId)).thenReturn(Optional.of(
                new com.nexus.commerce.application.port.out.UserAddressClientPort.UserAddressSnapshot(
                        addressId,
                        buyerId,
                        "SHIPPING",
                        "Home",
                        "Nguyen Van Winner",
                        "0901234567",
                        "123 Nguyen Hue",
                        null,
                        "Phường Bến Nghé",
                        "Thành phố Hồ Chí Minh",
                        "Vietnam",
                        "123 Nguyen Hue, Phường Bến Nghé, Thành phố Hồ Chí Minh",
                        null,
                        "79",
                        "26734",
                        202L,
                        20101L,
                        "MAPPED",
                        "2025-07-v1",
                        "VERIFIED",
                        "VIETMAP",
                        "STREET",
                        "NOT_CHECKED",
                        Instant.parse("2026-11-20T10:00:00Z"),
                        "123 Nguyen Hue",
                        null,
                        null,
                        null,
                        null,
                        true
                )
        ));

        EnsureAuctionOrderRequest req = new EnsureAuctionOrderRequest(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Sony Alpha A7 IV",
                "https://img.example.com/a7iv.jpg",
                BigDecimal.valueOf(3000000),
                Instant.now().plus(24, ChronoUnit.HOURS)
        );

        when(orderRepository.findByAuctionId(auctionId)).thenReturn(Optional.empty());
        when(orderRepository.findByIdempotencyKey("AUCTION-" + auctionId)).thenReturn(Optional.empty());
        when(orderRepository.findByOrderNumber(anyString())).thenReturn(Optional.empty());
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        OrderResponse res = service.ensureAuctionOrder(buyerId, req, "127.0.0.1");

        assertThat(res.shippingAddress()).isNotBlank();
        assertThat(res.receiver()).isNotNull();
        assertThat(res.receiver().fullName()).isEqualTo("Nguyen Van Winner");
        assertThat(res.receiver().phone()).isEqualTo("0901234567");
        assertThat(res.receiver().address()).isEqualTo("123 Nguyen Hue");
        assertThat(res.receiver().ward()).isEqualTo("Phường Bến Nghé");
        assertThat(res.receiver().city()).isEqualTo("Thành phố Hồ Chí Minh");
    }

    @Test
    @DisplayName("SCRUM-226: ensureAuctionOrder backfills default shippingAddress when existing auction order has null shippingAddress")
    void ensureAuctionOrder_whenExistingAuctionOrderHasNullShippingAddress_backfillsDefaultAddress() {
        UUID auctionId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID addressId = UUID.randomUUID();
        var addressClient = mock(com.nexus.commerce.application.port.out.UserAddressClientPort.class);
        service.setUserAddressClientPort(addressClient);

        Order existingNullAddressOrder = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-AUC-20261122-C775034B-CF1F22")
                .userId(buyerId)
                .auctionId(auctionId)
                .source("AUCTION")
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(3000000))
                .totalAmount(BigDecimal.valueOf(3000000))
                .shippingAddress(null)
                .build();

        when(orderRepository.findByAuctionId(auctionId)).thenReturn(Optional.of(existingNullAddressOrder));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(addressClient.getDefaultUserAddress(buyerId)).thenReturn(Optional.of(
                new com.nexus.commerce.application.port.out.UserAddressClientPort.UserAddressSnapshot(
                        addressId,
                        buyerId,
                        "SHIPPING",
                        "Home",
                        "Le Nguyen Ngoc",
                        "0988776655",
                        "88 Dong Khoi",
                        null,
                        "Phường Sài Gòn",
                        "Thành phố Hồ Chí Minh",
                        "Vietnam",
                        "88 Dong Khoi, Phường Sài Gòn, Thành phố Hồ Chí Minh",
                        null,
                        "79",
                        "26734",
                        202L,
                        20101L,
                        "MAPPED",
                        "2025-07-v1",
                        "VERIFIED",
                        "VIETMAP",
                        "STREET",
                        "NOT_CHECKED",
                        Instant.parse("2026-11-20T10:00:00Z"),
                        "88 Dong Khoi",
                        null,
                        null,
                        null,
                        null,
                        true
                )
        ));

        EnsureAuctionOrderRequest req = new EnsureAuctionOrderRequest(
                auctionId, null, null, null, null, null, null, null
        );

        OrderResponse res = service.ensureAuctionOrder(buyerId, req, "127.0.0.1");

        assertThat(res.shippingAddress()).isNotBlank();
        assertThat(res.receiver()).isNotNull();
        assertThat(res.receiver().fullName()).isEqualTo("Le Nguyen Ngoc");
        assertThat(res.receiver().phone()).isEqualTo("0988776655");
        assertThat(res.receiver().address()).isEqualTo("88 Dong Khoi");
    }

    @Test
    @DisplayName("payOrderWithWallet settles held 10% deposit and debits remaining balance atomically")
    void payOrderWithWallet_auctionOrderWithHeldDeposit_settlesAndDebitsRemaining() {
        UUID orderId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        Order auctionOrder = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-AUC-3500")
                .userId(buyerId)
                .auctionId(auctionId)
                .source("AUCTION")
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .totalAmount(new BigDecimal("3500000"))
                .build();

        var depositClient = mock(com.nexus.commerce.application.port.out.AuctionDepositClientPort.class);
        var outboxRepo = mock(com.nexus.commerce.domain.repository.OutboxEventRepository.class);
        service.setAuctionDepositClientPort(depositClient);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "outboxEventRepository", outboxRepo);

        when(orderRepository.findById(orderId)).thenReturn(Optional.of(auctionOrder));
        when(depositClient.getHeldDepositAmount(auctionId, buyerId)).thenReturn(new BigDecimal("300000"));
        when(userWalletClientPort.settleAndDebitBuyer(
                eq(buyerId),
                eq(new BigDecimal("3500000")),
                eq(new BigDecimal("300000")),
                eq("ORD-AUC-3500"),
                eq(auctionId.toString()),
                anyString()
        )).thenReturn(new WalletEscrowResult(
                UUID.randomUUID(), UUID.randomUUID(), buyerId, "BUYER",
                "SETTLE_AND_DEBIT_BUYER", "ORD-AUC-3500", "ORDER_PAYMENT",
                new BigDecimal("3500000"), new BigDecimal("3500000"), BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, "COMPLETED", false, Instant.now()
        ));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        OrderResponse res = service.payOrderWithWallet(buyerId, orderId.toString());

        assertThat(res.status()).isEqualTo(OrderStatus.PAID);
        verify(userWalletClientPort).settleAndDebitBuyer(
                eq(buyerId),
                eq(new BigDecimal("3500000")),
                eq(new BigDecimal("300000")),
                eq("ORD-AUC-3500"),
                eq(auctionId.toString()),
                anyString()
        );
        verify(userWalletClientPort, never()).debitBuyer(any(), any(), any(), any());

        ArgumentCaptor<OutboxEvent> outboxCaptor = ArgumentCaptor.forClass(OutboxEvent.class);
        verify(outboxRepo).save(outboxCaptor.capture());
        assertThat(outboxCaptor.getValue().getEventType()).isEqualTo("order.paid.v1");
        assertThat(outboxCaptor.getValue().getPayload()).contains("\"depositSettled\":true");
    }

    @Test
    @DisplayName("disburseOrderToSeller excludes shippingFee and applies 0% platform fee")
    void disburseOrderToSeller_excludesShippingFeeAndZeroPlatformFee() {
        UUID orderId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-SHIP-100")
                .status(OrderStatus.DELIVERED)
                .subtotal(new BigDecimal("1000000"))
                .shippingFee(new BigDecimal("35000"))
                .discountAmount(new BigDecimal("50000"))
                .totalAmount(new BigDecimal("985000"))
                .items(List.of(OrderItem.builder()
                        .orderItemId(UUID.randomUUID())
                        .sellerId(sellerId)
                        .subtotal(new BigDecimal("1000000"))
                        .build()))
                .build();

        service.disburseOrderToSeller(order);

        verify(userWalletClientPort).creditSeller(
                eq(sellerId),
                eq(new BigDecimal("950000")),
                eq("ORD-SHIP-100:" + sellerId),
                anyString()
        );
    }

    @Test
    @DisplayName("disburseOrderToSeller queues outbox retry when creditSeller fails")
    void disburseOrderToSeller_queuesOutboxRetryWhenCreditFails() {
        UUID orderId = UUID.randomUUID();
        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-RETRY-1")
                .status(OrderStatus.DELIVERED)
                .subtotal(new BigDecimal("800000"))
                .shippingFee(new BigDecimal("25000"))
                .discountAmount(BigDecimal.ZERO)
                .totalAmount(new BigDecimal("825000"))
                .items(List.of(OrderItem.builder()
                        .orderItemId(UUID.randomUUID())
                        .sellerId(sellerId)
                        .subtotal(new BigDecimal("800000"))
                        .build()))
                .build();

        var outboxRepo = mock(com.nexus.commerce.domain.repository.OutboxEventRepository.class);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "outboxEventRepository", outboxRepo);
        when(userWalletClientPort.creditSeller(any(), any(), anyString(), anyString()))
                .thenThrow(new RuntimeException("user-service temporary timeout"));

        service.disburseOrderToSeller(order);

        ArgumentCaptor<OutboxEvent> outboxCaptor = ArgumentCaptor.forClass(OutboxEvent.class);
        verify(outboxRepo).save(outboxCaptor.capture());
        assertThat(outboxCaptor.getValue().getEventType()).isEqualTo("seller.disbursement.retry.v1");
        assertThat(outboxCaptor.getValue().getPayload()).contains("800000");
    }
}
