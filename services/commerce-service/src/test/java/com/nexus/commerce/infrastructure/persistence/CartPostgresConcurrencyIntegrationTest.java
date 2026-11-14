package com.nexus.commerce.infrastructure.persistence;

import com.nexus.commerce.application.dto.request.AddToCartRequest;
import com.nexus.commerce.application.dto.response.AddToCartResponse;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.application.service.CartApplicationService;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.commerce.infrastructure.persistence.entity.CartJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@SpringBootTest
class CartPostgresConcurrencyIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private CartApplicationService cartApplicationService;

    @Autowired
    private SpringDataCartRepository cartRepository;

    @MockBean
    private CatalogClientPort catalogClientPort;

    @Test
    @DisplayName("Prove concurrent first-time Cart creation succeeds with real PostgreSQL database using REQUIRES_NEW retry")
    void concurrentFirstTimeCartCreation_succeedsAgainstPostgres() throws Exception {
        UUID newUserId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        String sku = "NX-AUD-8821";

        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId, skuId, sellerId, sku, BigDecimal.valueOf(100000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetails(eq(productId), eq(sku))).thenReturn(variantDetails);

        int threadCount = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        try {
            CountDownLatch startLatch = new CountDownLatch(1);
            CountDownLatch doneLatch = new CountDownLatch(threadCount);
            List<Future<AddToCartResponse>> futures = new ArrayList<>();

            for (int i = 0; i < threadCount; i++) {
                futures.add(executor.submit(() -> {
                    startLatch.await();
                    try {
                        return cartApplicationService.addToCart(newUserId, new AddToCartRequest(productId, sku, 1));
                    } finally {
                        doneLatch.countDown();
                    }
                }));
            }

            // Trigger both threads simultaneously
            startLatch.countDown();
            boolean completedInTime = doneLatch.await(5, TimeUnit.SECONDS);
            assertThat(completedInTime).as("Both concurrent threads should complete within 5 seconds").isTrue();

            // Verify both threads completed without exception
            for (Future<AddToCartResponse> future : futures) {
                AddToCartResponse response = future.get(5, TimeUnit.SECONDS);
                assertThat(response).isNotNull();
            }

            // Verify real PostgreSQL state: Exactly ONE active cart exists for this new user with eager items
            Optional<CartJpaEntity> activeCartOpt = cartRepository.findActiveByUserId(newUserId);
            assertThat(activeCartOpt).isPresent();
            CartJpaEntity savedCart = activeCartOpt.get();

            // Both quantities were aggregated safely into the single variant item
            assertThat(savedCart.getItems()).hasSize(1);
            assertThat(savedCart.getItems().get(0).getQuantity()).isEqualTo(2);
            assertThat(savedCart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));

            // Cleanup
            cartRepository.delete(savedCart);
        } finally {
            executor.shutdownNow();
        }
    }
}
