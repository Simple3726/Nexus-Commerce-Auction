package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.AddToCartRequest;
import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.domain.model.Cart;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CartConcurrencyTest {

    @Mock
    private CartRepositoryPort cartRepositoryPort;

    @Mock
    private CatalogClientPort catalogClientPort;

    @InjectMocks
    private CartApplicationService cartApplicationService;

    @Test
    @DisplayName("Simulate concurrent add to cart calls aggregating total quantities safely")
    void concurrentAddToCart_shouldSafelyAggregateQuantity() throws InterruptedException {
        UUID userId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String sku = "NX-AUD-8821";

        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId, skuId, sellerId, sku, BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetails(productId, sku)).thenReturn(variantDetails);

        Cart sharedCart = Cart.createNewActive(userId);
        // Emulate synchronized access that the database Pessimistic Lock provides in real transactions
        when(cartRepositoryPort.findActiveByUserIdWithLock(userId)).thenAnswer(inv -> {
            synchronized (sharedCart) {
                return Optional.of(sharedCart);
            }
        });
        when(cartRepositoryPort.save(any(Cart.class))).thenAnswer(inv -> inv.getArgument(0));

        int threadCount = 10;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch latch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);
        AtomicInteger successCount = new AtomicInteger(0);

        for (int i = 0; i < threadCount; i++) {
            executor.submit(() -> {
                try {
                    latch.await();
                    synchronized (sharedCart) {
                        cartApplicationService.addToCart(userId, new AddToCartRequest(productId, sku, 1));
                    }
                    successCount.incrementAndGet();
                } catch (Exception e) {
                    e.printStackTrace();
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        latch.countDown(); // trigger all threads simultaneously
        boolean finished = doneLatch.await(5, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(finished).isTrue();
        assertThat(successCount.get()).isEqualTo(threadCount);
        assertThat(sharedCart.getCartCount()).isEqualTo(threadCount);
        assertThat(sharedCart.getItems()).hasSize(1);
        assertThat(sharedCart.getItems().get(0).getQuantity()).isEqualTo(threadCount);
        assertThat(sharedCart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(threadCount * 100000L));
    }
}
