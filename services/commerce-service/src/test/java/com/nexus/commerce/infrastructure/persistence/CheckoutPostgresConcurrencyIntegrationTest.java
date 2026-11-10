package com.nexus.commerce.infrastructure.persistence;

import com.nexus.commerce.application.dto.request.InitializeCheckoutRequest;
import com.nexus.commerce.application.dto.response.CheckoutResponse;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.application.service.CheckoutApplicationService;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.commerce.domain.model.CheckoutStatus;
import com.nexus.commerce.infrastructure.persistence.entity.CartItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CartJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CheckoutJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.CheckoutSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@SpringBootTest
class CheckoutPostgresConcurrencyIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private CheckoutApplicationService checkoutApplicationService;

    @Autowired
    private SpringDataCartRepository cartRepository;

    @Autowired
    private CheckoutSpringDataRepository checkoutRepository;

    @MockBean
    private CatalogClientPort catalogClientPort;

    @Test
    @DisplayName("Concurrent initializeCheckout on the same cart returns the same open checkout session with exactly one checkout created in PostgreSQL")
    void concurrentCheckoutInitialization_sameCart_succeedsWithSingleOpenCheckout() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId, skuId, sellerId, "SKU-CONC-1", BigDecimal.valueOf(150000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(eq(productId), eq(skuId)))
                .thenReturn(Optional.of(variantDetails));

        CartJpaEntity cart = seedCartWithItem(buyerId, productId, skuId, sellerId, 2, BigDecimal.valueOf(150000));
        UUID cartId = cart.getCartId();

        int threadCount = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        try {
            CountDownLatch startLatch = new CountDownLatch(1);
            CountDownLatch doneLatch = new CountDownLatch(threadCount);
            List<Future<CheckoutResponse>> futures = new ArrayList<>();

            for (int i = 0; i < threadCount; i++) {
                futures.add(executor.submit(() -> {
                    startLatch.await();
                    try {
                        return checkoutApplicationService.initializeCheckout(
                                buyerId, new InitializeCheckoutRequest(cartId, null)
                        );
                    } finally {
                        doneLatch.countDown();
                    }
                }));
            }

            // Fire both threads simultaneously
            startLatch.countDown();
            boolean completedInTime = doneLatch.await(5, TimeUnit.SECONDS);
            assertThat(completedInTime).as("Both concurrent threads should complete within 5 seconds").isTrue();

            // Verify both threads succeeded
            CheckoutResponse resp1 = futures.get(0).get(5, TimeUnit.SECONDS);
            CheckoutResponse resp2 = futures.get(1).get(5, TimeUnit.SECONDS);

            assertThat(resp1).isNotNull();
            assertThat(resp2).isNotNull();
            assertThat(resp1.checkoutId())
                    .as("Both concurrent requests for the same cart must return the identical checkout session")
                    .isEqualTo(resp2.checkoutId());

            // Verify PostgreSQL state: exactly ONE open checkout exists for this cart
            Optional<CheckoutJpaEntity> openOpt = checkoutRepository.findByCartIdAndStatusIn(
                    cartId, List.of(CheckoutStatus.STARTED, CheckoutStatus.CONFIRMED)
            );
            assertThat(openOpt).isPresent();
            assertThat(openOpt.get().getCheckoutId()).isEqualTo(resp1.checkoutId());

            List<CheckoutJpaEntity> allCheckouts = checkoutRepository.findByCartId(cartId);
            assertThat(allCheckouts).hasSize(1);

            // Cleanup
            checkoutRepository.deleteAll(allCheckouts);
            cartRepository.delete(cart);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @DisplayName("Concurrent initializeCheckout with identical idempotencyKey returns the same checkout session with exactly one checkout created in PostgreSQL")
    void concurrentCheckoutInitialization_sameIdempotencyKey_succeedsWithSameCheckout() throws Exception {
        UUID buyerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String sharedIdempotencyKey = "idemp-" + UUID.randomUUID();

        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId, skuId, sellerId, "SKU-CONC-2", BigDecimal.valueOf(200000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(eq(productId), eq(skuId)))
                .thenReturn(Optional.of(variantDetails));

        CartJpaEntity cart = seedCartWithItem(buyerId, productId, skuId, sellerId, 1, BigDecimal.valueOf(200000));
        UUID cartId = cart.getCartId();

        int threadCount = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        try {
            CountDownLatch startLatch = new CountDownLatch(1);
            CountDownLatch doneLatch = new CountDownLatch(threadCount);
            List<Future<CheckoutResponse>> futures = new ArrayList<>();

            for (int i = 0; i < threadCount; i++) {
                futures.add(executor.submit(() -> {
                    startLatch.await();
                    try {
                        return checkoutApplicationService.initializeCheckout(
                                buyerId, new InitializeCheckoutRequest(cartId, sharedIdempotencyKey)
                        );
                    } finally {
                        doneLatch.countDown();
                    }
                }));
            }

            // Fire both threads simultaneously
            startLatch.countDown();
            boolean completedInTime = doneLatch.await(5, TimeUnit.SECONDS);
            assertThat(completedInTime).as("Both concurrent threads should complete within 5 seconds").isTrue();

            CheckoutResponse resp1 = futures.get(0).get(5, TimeUnit.SECONDS);
            CheckoutResponse resp2 = futures.get(1).get(5, TimeUnit.SECONDS);

            assertThat(resp1).isNotNull();
            assertThat(resp2).isNotNull();
            assertThat(resp1.checkoutId())
                    .as("Both concurrent requests with same idempotency key must return the identical checkout")
                    .isEqualTo(resp2.checkoutId());

            // Verify PostgreSQL state: exactly ONE checkout exists for this idempotency key
            Optional<CheckoutJpaEntity> idempOpt = checkoutRepository.findByIdempotencyKey(sharedIdempotencyKey);
            assertThat(idempOpt).isPresent();
            assertThat(idempOpt.get().getCheckoutId()).isEqualTo(resp1.checkoutId());

            List<CheckoutJpaEntity> allCheckouts = checkoutRepository.findByCartId(cartId);
            assertThat(allCheckouts).hasSize(1);

            // Cleanup
            checkoutRepository.deleteAll(allCheckouts);
            cartRepository.delete(cart);
        } finally {
            executor.shutdownNow();
        }
    }

    private CartJpaEntity seedCartWithItem(
            UUID buyerId, UUID productId, UUID skuId, UUID sellerId, int quantity, BigDecimal unitPrice
    ) {
        CartJpaEntity cart = new CartJpaEntity();
        cart.setCartId(UUID.randomUUID());
        cart.setUserId(buyerId);
        cart.setStatus(CartStatus.ACTIVE);
        cart.setCurrency("VND");
        cart.setSubtotal(unitPrice.multiply(BigDecimal.valueOf(quantity)));
        cart.setTaxAmount(BigDecimal.ZERO);
        cart.setDiscountAmount(BigDecimal.ZERO);
        cart.setShippingFee(BigDecimal.ZERO);
        cart.setTotalAmount(cart.getSubtotal());
        cart.setCreatedAt(Instant.now());
        cart.setUpdatedAt(Instant.now());

        CartItemJpaEntity item = new CartItemJpaEntity();
        item.setCartItemId(UUID.randomUUID());
        item.setCart(cart);
        item.setProductId(productId);
        item.setSkuId(skuId);
        item.setSellerId(sellerId);
        item.setQuantity(quantity);
        item.setUnitPrice(unitPrice);
        item.setSubtotal(cart.getSubtotal());
        item.setCreatedAt(Instant.now());
        item.setUpdatedAt(Instant.now());

        cart.getItems().add(item);
        return cartRepository.save(cart);
    }
}

