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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class CheckoutPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private SpringDataCartRepository cartRepository;

    @Autowired
    private CheckoutSpringDataRepository checkoutRepository;

    @Autowired
    private CheckoutApplicationService checkoutApplicationService;

    @MockBean
    private CatalogClientPort catalogClientPort;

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
    }

    @Test
    @DisplayName("initializeCheckout persists checkout and checkout items to PostgreSQL database")
    void initializeCheckout_persistsToDatabase() {
        // 1. Seed active Cart with 1 item in PostgreSQL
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

        CartItemJpaEntity cartItem = new CartItemJpaEntity();
        cartItem.setCartItemId(UUID.randomUUID());
        cartItem.setCart(cart);
        cartItem.setProductId(productId);
        cartItem.setSkuId(skuId);
        cartItem.setSellerId(sellerId);
        cartItem.setQuantity(2);
        cartItem.setUnitPrice(BigDecimal.valueOf(100000));
        cartItem.setSubtotal(BigDecimal.valueOf(200000));
        cartItem.setCreatedAt(Instant.now());
        cartItem.setUpdatedAt(Instant.now());
        cart.getItems().add(cartItem);

        cartRepository.saveAndFlush(cart);

        // 2. Mock Catalog live response
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId,
                skuId,
                sellerId,
                "SKU-POSTGRES-1",
                BigDecimal.valueOf(120000), // Live price is 120,000
                "VND",
                "ACTIVE",
                "ACTIVE",
                "Real Database Product",
                "Variant One"
        );
        when(catalogClientPort.getVariantDetailsById(eq(productId), eq(skuId)))
                .thenReturn(Optional.of(variantDetails));

        // 3. Initialize checkout via Application Service
        InitializeCheckoutRequest request = new InitializeCheckoutRequest(cart.getCartId(), "idemp-pg-test-1");
        CheckoutResponse response = checkoutApplicationService.initializeCheckout(buyerId, request);

        // 4. Verify returned response
        assertThat(response).isNotNull();
        assertThat(response.checkoutId()).isNotNull();
        assertThat(response.cartId()).isEqualTo(cart.getCartId());
        assertThat(response.userId()).isEqualTo(buyerId);
        assertThat(response.status()).isEqualTo(CheckoutStatus.STARTED);
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(240000)); // 2 * 120,000
        assertThat(response.totalAmount()).isEqualByComparingTo(BigDecimal.valueOf(240000));
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).productName()).isEqualTo("Real Database Product");

        // 5. Query PostgreSQL directly to verify persistence
        Optional<CheckoutJpaEntity> persisted = checkoutRepository.findById(response.checkoutId());
        assertThat(persisted).isPresent();
        CheckoutJpaEntity entity = persisted.get();
        assertThat(entity.getStatus()).isEqualTo(CheckoutStatus.STARTED);
        assertThat(entity.getCartId()).isEqualTo(cart.getCartId());
        assertThat(entity.getUserId()).isEqualTo(buyerId);
        assertThat(entity.getIdempotencyKey()).isEqualTo("idemp-pg-test-1");
        assertThat(entity.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(240000));
        assertThat(entity.getItems()).hasSize(1);
        assertThat(entity.getItems().get(0).getQuantity()).isEqualTo(2);
        assertThat(entity.getItems().get(0).getUnitPrice()).isEqualByComparingTo(BigDecimal.valueOf(120000));
        assertThat(entity.getItems().get(0).getProductName()).isEqualTo("Real Database Product");
    }
}

