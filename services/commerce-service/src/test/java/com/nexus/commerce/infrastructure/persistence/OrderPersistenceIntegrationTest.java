package com.nexus.commerce.infrastructure.persistence;

import com.nexus.commerce.application.dto.request.CreateOrderRequest;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.ShippingQuoteResult;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.application.service.OrderApplicationService;
import com.nexus.commerce.application.service.PaymentApplicationService;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.commerce.domain.model.CheckoutStatus;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.infrastructure.persistence.entity.*;
import com.nexus.commerce.infrastructure.persistence.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class OrderPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private SpringDataCartRepository cartRepository;

    @Autowired
    private CheckoutSpringDataRepository checkoutRepository;

    @Autowired
    private OrderSpringDataRepository orderRepository;

    @Autowired
    private OrderStatusHistorySpringDataRepository historyRepository;

    @Autowired
    private OrderApplicationService orderApplicationService;

    @MockBean
    private FulfillmentClientPort fulfillmentClientPort;

    @MockBean
    private PaymentApplicationService paymentApplicationService;

    private UUID buyerId;
    private UUID productId;
    private UUID skuId;
    private UUID sellerId;

    @BeforeEach
    void setUp() {
        buyerId = UUID.randomUUID();
        productId = UUID.randomUUID();
        skuId = UUID.randomUUID();
        sellerId = UUID.randomUUID();

        when(fulfillmentClientPort.reserveInventory(any(), any(), any(), any()))
                .thenReturn(new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plusSeconds(900)));
        when(fulfillmentClientPort.getShippingQuote(any(), any(), any()))
                .thenReturn(new ShippingQuoteResult(BigDecimal.ZERO, UUID.randomUUID(), "STANDARD", 3));
        when(paymentApplicationService.initiatePayment(any(), any(), any()))
                .thenReturn(PaymentSessionResult.builder()
                        .paymentUrl("https://sandbox.vnpayment.vn/test")
                        .provider(PaymentProvider.VNPAY)
                        .providerRef("REF-123")
                        .expiresAt(Instant.now().plusSeconds(900))
                        .build());
    }

    @Test
    @DisplayName("placeOrder persists order, order items and order status history to PostgreSQL and completes checkout")
    void placeOrder_persistsOrderAndHistoryToPostgres() {
        // 1. Seed Cart in PostgreSQL
        CartJpaEntity cart = new CartJpaEntity();
        cart.setCartId(UUID.randomUUID());
        cart.setUserId(buyerId);
        cart.setStatus(CartStatus.ACTIVE);
        cart.setCurrency("VND");
        cart.setSubtotal(BigDecimal.valueOf(200000));
        cart.setTaxAmount(BigDecimal.ZERO);
        cart.setDiscountAmount(BigDecimal.ZERO);
        cart.setShippingFee(BigDecimal.ZERO);
        cart.setTotalAmount(BigDecimal.valueOf(200000));
        cart.setCreatedAt(Instant.now());
        cart.setUpdatedAt(Instant.now());
        cart.setItems(new ArrayList<>());
        cartRepository.saveAndFlush(cart);

        // 2. Seed Checkout with 1 item in PostgreSQL
        CheckoutJpaEntity checkout = new CheckoutJpaEntity();
        checkout.setCheckoutId(UUID.randomUUID());
        checkout.setCartId(cart.getCartId());
        checkout.setUserId(buyerId);
        checkout.setIdempotencyKey("ck-pg-idemp-1");
        checkout.setStatus(CheckoutStatus.CONFIRMED);
        checkout.setCarrierServiceCode("STANDARD");
        checkout.setExpiresAt(Instant.now().plus(15, ChronoUnit.MINUTES));
        checkout.setCurrency("VND");
        checkout.setSubtotal(BigDecimal.valueOf(200000));
        checkout.setTaxAmount(BigDecimal.ZERO);
        checkout.setDiscountAmount(BigDecimal.ZERO);
        checkout.setShippingFee(BigDecimal.ZERO);
        checkout.setTotalAmount(BigDecimal.valueOf(200000));
        checkout.setShippingAddress("{\"street\":\"123 Nguyễn Trãi\"}");
        checkout.setCreatedAt(Instant.now());
        checkout.setUpdatedAt(Instant.now());
        checkout.setItems(new ArrayList<>());

        CheckoutItemJpaEntity item = new CheckoutItemJpaEntity();
        item.setCheckoutItemId(UUID.randomUUID());
        item.setCheckout(checkout);
        item.setProductId(productId);
        item.setSkuId(skuId);
        item.setSellerId(sellerId);
        item.setProductName("Postgres Test Product");
        item.setSkuCode("SKU-PG-01");
        item.setVariantName("Black");
        item.setQuantity(2);
        item.setUnitPrice(BigDecimal.valueOf(100000));
        item.setSubtotal(BigDecimal.valueOf(200000));
        checkout.getItems().add(item);

        checkoutRepository.saveAndFlush(checkout);

        // 3. Place order via OrderApplicationService
        CreateOrderRequest request = new CreateOrderRequest(
                checkout.getCheckoutId(), "ord-pg-idemp-1", "{\"city\":\"HCMC\"}", "VNPAY", "Test note"
        );
        OrderResponse response = orderApplicationService.placeOrder(buyerId, request);

        // 4. Verify returned response
        assertThat(response).isNotNull();
        assertThat(response.orderId()).isNotNull();
        assertThat(response.orderNumber()).startsWith("ORD-");
        assertThat(response.checkoutId()).isEqualTo(checkout.getCheckoutId());
        assertThat(response.userId()).isEqualTo(buyerId);
        assertThat(response.source()).isEqualTo("CART");
        assertThat(response.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).productName()).isEqualTo("Postgres Test Product");

        // 5. Query PostgreSQL directly to verify Order persistence
        Optional<OrderJpaEntity> orderOpt = orderRepository.findById(response.orderId());
        assertThat(orderOpt).isPresent();
        OrderJpaEntity savedOrder = orderOpt.get();
        assertThat(savedOrder.getOrderNumber()).isEqualTo(response.orderNumber());
        assertThat(savedOrder.getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT.name());
        assertThat(savedOrder.getSource()).isEqualTo("CART");
        assertThat(savedOrder.getItems()).hasSize(1);
        assertThat(savedOrder.getItems().get(0).getProductName()).isEqualTo("Postgres Test Product");
        assertThat(savedOrder.getItems().get(0).getQuantity()).isEqualTo(2);

        // 6. Verify OrderStatusHistory in PostgreSQL
        List<OrderStatusHistoryJpaEntity> historyList = historyRepository.findByOrderIdOrderByChangedAtAsc(response.orderId());
        assertThat(historyList).hasSize(1);
        assertThat(historyList.get(0).getNewStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT.name());
        assertThat(historyList.get(0).getChangedBy()).isEqualTo(buyerId);

        // 7. Verify Checkout updated to COMPLETED in PostgreSQL
        Optional<CheckoutJpaEntity> updatedCheckoutOpt = checkoutRepository.findById(checkout.getCheckoutId());
        assertThat(updatedCheckoutOpt).isPresent();
        assertThat(updatedCheckoutOpt.get().getStatus()).isEqualTo(CheckoutStatus.COMPLETED);

        // 8. Verify Cart updated to CONVERTED in PostgreSQL
        Optional<CartJpaEntity> updatedCartOpt = cartRepository.findById(cart.getCartId());
        assertThat(updatedCartOpt).isPresent();
        assertThat(updatedCartOpt.get().getStatus()).isEqualTo(CartStatus.CONVERTED);
    }

    @Test
    @DisplayName("placeOrder idempotent replay returns existing order without creating duplicate rows")
    void placeOrder_idempotentReplay_returnsExistingOrder() {
        // Seed Cart & Checkout
        CartJpaEntity cart = new CartJpaEntity();
        cart.setCartId(UUID.randomUUID());
        cart.setUserId(buyerId);
        cart.setStatus(CartStatus.ACTIVE);
        cart.setCurrency("VND");
        cart.setSubtotal(BigDecimal.valueOf(100000));
        cart.setTaxAmount(BigDecimal.ZERO);
        cart.setDiscountAmount(BigDecimal.ZERO);
        cart.setShippingFee(BigDecimal.ZERO);
        cart.setTotalAmount(BigDecimal.valueOf(100000));
        cart.setCreatedAt(Instant.now());
        cart.setUpdatedAt(Instant.now());
        cart.setItems(new ArrayList<>());
        cartRepository.saveAndFlush(cart);

        CheckoutJpaEntity checkout = new CheckoutJpaEntity();
        checkout.setCheckoutId(UUID.randomUUID());
        checkout.setCartId(cart.getCartId());
        checkout.setUserId(buyerId);
        checkout.setIdempotencyKey("ck-idemp-replay-1");
        checkout.setStatus(CheckoutStatus.CONFIRMED);
        checkout.setCarrierServiceCode("STANDARD");
        checkout.setShippingAddress("{\"street\":\"123 Nguyễn Trãi\"}");
        checkout.setExpiresAt(Instant.now().plus(15, ChronoUnit.MINUTES));
        checkout.setCurrency("VND");
        checkout.setSubtotal(BigDecimal.valueOf(100000));
        checkout.setTaxAmount(BigDecimal.ZERO);
        checkout.setDiscountAmount(BigDecimal.ZERO);
        checkout.setShippingFee(BigDecimal.ZERO);
        checkout.setTotalAmount(BigDecimal.valueOf(100000));
        checkout.setCreatedAt(Instant.now());
        checkout.setUpdatedAt(Instant.now());
        checkout.setItems(new ArrayList<>());

        CheckoutItemJpaEntity item = new CheckoutItemJpaEntity();
        item.setCheckoutItemId(UUID.randomUUID());
        item.setCheckout(checkout);
        item.setProductId(productId);
        item.setSkuId(skuId);
        item.setSellerId(sellerId);
        item.setProductName("Replay Product");
        item.setQuantity(1);
        item.setUnitPrice(BigDecimal.valueOf(100000));
        item.setSubtotal(BigDecimal.valueOf(100000));
        checkout.getItems().add(item);

        checkoutRepository.saveAndFlush(checkout);

        CreateOrderRequest request = new CreateOrderRequest(
                checkout.getCheckoutId(), "idemp-replay-key", null, null, null
        );

        // First call
        OrderResponse resp1 = orderApplicationService.placeOrder(buyerId, request);
        assertThat(resp1).isNotNull();

        // Second call with same idempotency key & checkout
        OrderResponse resp2 = orderApplicationService.placeOrder(buyerId, request);
        assertThat(resp2).isNotNull();
        assertThat(resp2.orderId()).isEqualTo(resp1.orderId());
        assertThat(resp2.orderNumber()).isEqualTo(resp1.orderNumber());

        // Verify only 1 order exists for this checkout in DB
        Optional<OrderJpaEntity> orderForCheckout = orderRepository.findByCheckoutId(checkout.getCheckoutId());
        assertThat(orderForCheckout).isPresent();
        assertThat(orderForCheckout.get().getOrderId()).isEqualTo(resp1.orderId());
    }
}

