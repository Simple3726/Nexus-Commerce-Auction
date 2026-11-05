package com.nexus.commerce.infrastructure.persistence;

import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.ShippingQuoteResult;
import com.nexus.commerce.application.dto.request.CreateOrderRequest;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.application.service.OrderApplicationService;
import com.nexus.commerce.application.service.PaymentApplicationService;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.commerce.domain.model.CheckoutStatus;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.infrastructure.persistence.entity.CartJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CheckoutItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CheckoutJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.OrderJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.CheckoutSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.OrderSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.OrderStatusHistorySpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@SpringBootTest
class OrderPostgresConcurrencyIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private OrderApplicationService orderApplicationService;

    @Autowired
    private SpringDataCartRepository cartRepository;

    @Autowired
    private CheckoutSpringDataRepository checkoutRepository;

    @Autowired
    private OrderSpringDataRepository orderRepository;

    @Autowired
    private OrderStatusHistorySpringDataRepository historyRepository;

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
                .thenReturn(new ShippingQuoteResult(BigDecimal.valueOf(25000), UUID.randomUUID(), "STANDARD", 3));
        when(paymentApplicationService.initiatePayment(any(), any(), any()))
                .thenReturn(PaymentSessionResult.builder()
                        .paymentUrl("https://sandbox.vnpayment.vn/test")
                        .provider(PaymentProvider.VNPAY)
                        .providerRef("REF-CONC-TEST")
                        .expiresAt(Instant.now().plusSeconds(900))
                        .build());
    }

    private CheckoutJpaEntity seedConfirmedCheckout(UUID cartId, UUID buyerId, String idempotencyKey) {
        CheckoutJpaEntity checkout = new CheckoutJpaEntity();
        checkout.setCheckoutId(UUID.randomUUID());
        checkout.setCartId(cartId);
        checkout.setUserId(buyerId);
        checkout.setIdempotencyKey(idempotencyKey);
        checkout.setStatus(CheckoutStatus.CONFIRMED);
        checkout.setCarrierServiceCode("STANDARD");
        checkout.setShippingAddress("{\"street\":\"123 Nguyen Trai\"}");
        checkout.setExpiresAt(Instant.now().plus(15, ChronoUnit.MINUTES));
        checkout.setCurrency("VND");
        checkout.setSubtotal(BigDecimal.valueOf(200000));
        checkout.setTaxAmount(BigDecimal.ZERO);
        checkout.setDiscountAmount(BigDecimal.ZERO);
        checkout.setShippingFee(BigDecimal.valueOf(25000));
        checkout.setTotalAmount(BigDecimal.valueOf(225000));
        checkout.setCreatedAt(Instant.now());
        checkout.setUpdatedAt(Instant.now());
        checkout.setItems(new ArrayList<>());

        CheckoutItemJpaEntity item = new CheckoutItemJpaEntity();
        item.setCheckoutItemId(UUID.randomUUID());
        item.setCheckout(checkout);
        item.setProductId(productId);
        item.setSkuId(skuId);
        item.setSellerId(sellerId);
        item.setProductName("Concurrency Test Product");
        item.setSkuCode("SKU-CONC-01");
        item.setVariantName("Black");
        item.setQuantity(2);
        item.setUnitPrice(BigDecimal.valueOf(100000));
        item.setSubtotal(BigDecimal.valueOf(200000));
        checkout.getItems().add(item);

        return checkoutRepository.saveAndFlush(checkout);
    }

    private CartJpaEntity seedActiveCart(UUID buyerId) {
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
        return cartRepository.saveAndFlush(cart);
    }

    @Test
    @DisplayName("Concurrent placeOrder on same checkout session creates exactly one order in PostgreSQL and completes checkout")
    void concurrentPlaceOrder_sameCheckout_succeedsWithSingleOrder() throws Exception {
        CartJpaEntity cart = seedActiveCart(buyerId);
        CheckoutJpaEntity checkout = seedConfirmedCheckout(cart.getCartId(), buyerId, "idemp-ck-conc-1");
        UUID checkoutId = checkout.getCheckoutId();

        int threadCount = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        try {
            CountDownLatch startLatch = new CountDownLatch(1);
            CountDownLatch doneLatch = new CountDownLatch(threadCount);
            List<Future<OrderResponse>> futures = new ArrayList<>();

            for (int i = 0; i < threadCount; i++) {
                final int idx = i;
                futures.add(executor.submit(() -> {
                    startLatch.await();
                    try {
                        return orderApplicationService.placeOrder(
                                buyerId,
                                new CreateOrderRequest(checkoutId, "ord-idemp-" + idx, "{\"street\":\"123 Nguyen Trai\"}", "COD", null)
                        );
                    } finally {
                        doneLatch.countDown();
                    }
                }));
            }

            // Trigger both threads simultaneously
            startLatch.countDown();
            boolean completedInTime = doneLatch.await(10, TimeUnit.SECONDS);
            assertThat(completedInTime).as("Both concurrent threads should complete within 10 seconds").isTrue();

            OrderResponse resp1 = futures.get(0).get(10, TimeUnit.SECONDS);
            OrderResponse resp2 = futures.get(1).get(10, TimeUnit.SECONDS);

            assertThat(resp1).isNotNull();
            assertThat(resp2).isNotNull();
            assertThat(resp1.orderId())
                    .as("Both concurrent requests for same checkout session must return identical order")
                    .isEqualTo(resp2.orderId());

            // Verify in PostgreSQL: exactly ONE order exists for this checkout
            Optional<OrderJpaEntity> orderForCheckout = orderRepository.findByCheckoutId(checkoutId);
            assertThat(orderForCheckout).isPresent();
            assertThat(orderForCheckout.get().getOrderId()).isEqualTo(resp1.orderId());

            // Verify checkout status updated to COMPLETED in PostgreSQL
            CheckoutJpaEntity updatedCheckout = checkoutRepository.findById(checkoutId).orElseThrow();
            assertThat(updatedCheckout.getStatus()).isEqualTo(CheckoutStatus.COMPLETED);

            // Verify cart status updated to CONVERTED in PostgreSQL
            CartJpaEntity updatedCart = cartRepository.findById(cart.getCartId()).orElseThrow();
            assertThat(updatedCart.getStatus()).isEqualTo(CartStatus.CONVERTED);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @DisplayName("Concurrent placeOrder with same idempotencyKey returns consistent order without duplicates")
    void concurrentPlaceOrder_sameIdempotencyKey_returnsConsistentOrder() throws Exception {
        CartJpaEntity cart = seedActiveCart(buyerId);
        CheckoutJpaEntity checkout = seedConfirmedCheckout(cart.getCartId(), buyerId, "idemp-ck-conc-2");
        UUID checkoutId = checkout.getCheckoutId();
        String sharedIdempKey = "ord-shared-idemp-" + UUID.randomUUID();

        int threadCount = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        try {
            CountDownLatch startLatch = new CountDownLatch(1);
            CountDownLatch doneLatch = new CountDownLatch(threadCount);
            List<Future<OrderResponse>> futures = new ArrayList<>();

            for (int i = 0; i < threadCount; i++) {
                futures.add(executor.submit(() -> {
                    startLatch.await();
                    try {
                        return orderApplicationService.placeOrder(
                                buyerId,
                                new CreateOrderRequest(checkoutId, sharedIdempKey, "{\"street\":\"123 Nguyen Trai\"}", "COD", null)
                        );
                    } finally {
                        doneLatch.countDown();
                    }
                }));
            }

            startLatch.countDown();
            boolean completedInTime = doneLatch.await(10, TimeUnit.SECONDS);
            assertThat(completedInTime).as("Both concurrent threads should complete within 10 seconds").isTrue();

            OrderResponse resp1 = futures.get(0).get(10, TimeUnit.SECONDS);
            OrderResponse resp2 = futures.get(1).get(10, TimeUnit.SECONDS);

            assertThat(resp1.orderId()).isEqualTo(resp2.orderId());
            assertThat(resp1.orderNumber()).isEqualTo(resp2.orderNumber());

            Optional<OrderJpaEntity> orderByIdemp = orderRepository.findByIdempotencyKey(sharedIdempKey);
            assertThat(orderByIdemp).isPresent();
            assertThat(orderByIdemp.get().getOrderId()).isEqualTo(resp1.orderId());
        } finally {
            executor.shutdownNow();
        }
    }
}

