package com.nexus.commerce.infrastructure.persistence;

import com.nexus.commerce.application.dto.response.CartResponse;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.application.service.CartApplicationService;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.commerce.infrastructure.persistence.entity.CartItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CartJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartItemRepository;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class CartPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private SpringDataCartRepository cartRepository;

    @Autowired
    private SpringDataCartItemRepository cartItemRepository;

    @Autowired
    private CartApplicationService cartApplicationService;

    @MockBean
    private CatalogClientPort catalogClientPort;

    private UUID testUserId;

    @BeforeEach
    void setUp() {
        testUserId = UUID.randomUUID();
    }

    @Test
    @DisplayName("GET Cart does not modify or create any database records when cart does not exist")
    void getCart_whenCartDoesNotExist_doesNotCreateDbRecord() {
        UUID newUserId = UUID.randomUUID();

        CartResponse response = cartApplicationService.getCart(newUserId);

        assertThat(response.items()).isEmpty();
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(cartRepository.findActiveByUserId(newUserId)).isEmpty();
    }

    @Test
    @DisplayName("GET Cart displays new live Catalog price without updating stored DB price or updated_at")
    void getCart_displaysNewPrice_withoutMutatingDbSnapshot() {
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID cartItemId = UUID.randomUUID();

        Instant initialUpdatedAt = Instant.now().minusSeconds(60);

        CartJpaEntity cart = new CartJpaEntity();
        cart.setCartId(UUID.randomUUID());
        cart.setUserId(testUserId);
        cart.setStatus(CartStatus.ACTIVE);
        cart.setCurrency("VND");
        cart.setSubtotal(BigDecimal.valueOf(100000));
        cart.setTaxAmount(BigDecimal.ZERO);
        cart.setDiscountAmount(BigDecimal.ZERO);
        cart.setShippingFee(BigDecimal.ZERO);
        cart.setTotalAmount(BigDecimal.valueOf(100000));
        cart.setCreatedAt(initialUpdatedAt);
        cart.setUpdatedAt(initialUpdatedAt);

        CartItemJpaEntity item = new CartItemJpaEntity();
        item.setCartItemId(cartItemId);
        item.setProductId(productId);
        item.setSkuId(skuId);
        item.setSellerId(UUID.randomUUID());
        item.setQuantity(1);
        item.setUnitPrice(BigDecimal.valueOf(100000));
        item.setSubtotal(BigDecimal.valueOf(100000));
        item.setCreatedAt(initialUpdatedAt);
        item.setUpdatedAt(initialUpdatedAt);
        cart.addItem(item);

        cartRepository.saveAndFlush(cart);

        // Catalog live price has changed to 150,000 VND
        CatalogVariantDetails liveVariant = new CatalogVariantDetails(
                productId, skuId, item.getSellerId(), "SKU-99", BigDecimal.valueOf(150000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(productId, skuId)).thenReturn(Optional.of(liveVariant));

        // Call GET cart
        CartResponse response = cartApplicationService.getCart(testUserId);

        // Response reflects live price
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).price()).isEqualByComparingTo(BigDecimal.valueOf(150000));
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(150000));

        // Database record remains untouched with original stored price and unchanged updated_at
        CartJpaEntity dbCart = cartRepository.findActiveByUserId(testUserId).orElseThrow();
        assertThat(dbCart.getItems().get(0).getUnitPrice()).isEqualByComparingTo(BigDecimal.valueOf(100000));
        assertThat(dbCart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(100000));
        assertThat(dbCart.getUpdatedAt()).isEqualTo(initialUpdatedAt);
    }

    @Test
    @DisplayName("DELETE last item retains ACTIVE Cart in database with zero subtotal")
    void deleteLastItem_retainsActiveCartWithZeroTotals() {
        UUID cartItemId = UUID.randomUUID();

        CartJpaEntity cart = new CartJpaEntity();
        cart.setCartId(UUID.randomUUID());
        cart.setUserId(testUserId);
        cart.setStatus(CartStatus.ACTIVE);
        cart.setCurrency("VND");
        cart.setSubtotal(BigDecimal.valueOf(50000));
        cart.setTaxAmount(BigDecimal.ZERO);
        cart.setDiscountAmount(BigDecimal.ZERO);
        cart.setShippingFee(BigDecimal.ZERO);
        cart.setTotalAmount(BigDecimal.valueOf(50000));
        cart.setCreatedAt(Instant.now());
        cart.setUpdatedAt(Instant.now());

        CartItemJpaEntity item = new CartItemJpaEntity();
        item.setCartItemId(cartItemId);
        item.setProductId(UUID.randomUUID());
        item.setSkuId(UUID.randomUUID());
        item.setSellerId(UUID.randomUUID());
        item.setQuantity(1);
        item.setUnitPrice(BigDecimal.valueOf(50000));
        item.setSubtotal(BigDecimal.valueOf(50000));
        item.setCreatedAt(Instant.now());
        item.setUpdatedAt(Instant.now());
        cart.addItem(item);

        cartRepository.saveAndFlush(cart);

        // Remove item
        cartApplicationService.removeCartItem(testUserId, cartItemId);

        // Cart is still ACTIVE in DB, but with 0 items and 0 subtotal
        Optional<CartJpaEntity> updatedCart = cartRepository.findActiveByUserId(testUserId);
        assertThat(updatedCart).isPresent();
        assertThat(updatedCart.get().getStatus()).isEqualTo(CartStatus.ACTIVE);
        assertThat(updatedCart.get().getItems()).isEmpty();
        assertThat(updatedCart.get().getSubtotal()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(updatedCart.get().getTotalAmount()).isEqualByComparingTo(BigDecimal.ZERO);
    }

    @Test
    @DisplayName("Unique constraint ux_cart_one_active_per_user prevents two active carts for same user")
    void uniqueActiveCartPerUser_enforced() {
        CartJpaEntity cart1 = new CartJpaEntity();
        cart1.setCartId(UUID.randomUUID());
        cart1.setUserId(testUserId);
        cart1.setStatus(CartStatus.ACTIVE);
        cart1.setCurrency("VND");
        cart1.setSubtotal(BigDecimal.ZERO);
        cart1.setTaxAmount(BigDecimal.ZERO);
        cart1.setDiscountAmount(BigDecimal.ZERO);
        cart1.setShippingFee(BigDecimal.ZERO);
        cart1.setTotalAmount(BigDecimal.ZERO);
        cart1.setCreatedAt(Instant.now());
        cart1.setUpdatedAt(Instant.now());
        cartRepository.saveAndFlush(cart1);

        CartJpaEntity cart2 = new CartJpaEntity();
        cart2.setCartId(UUID.randomUUID());
        cart2.setUserId(testUserId);
        cart2.setStatus(CartStatus.ACTIVE);
        cart2.setCurrency("VND");
        cart2.setSubtotal(BigDecimal.ZERO);
        cart2.setTaxAmount(BigDecimal.ZERO);
        cart2.setDiscountAmount(BigDecimal.ZERO);
        cart2.setShippingFee(BigDecimal.ZERO);
        cart2.setTotalAmount(BigDecimal.ZERO);
        cart2.setCreatedAt(Instant.now());
        cart2.setUpdatedAt(Instant.now());

        assertThatThrownBy(() -> cartRepository.saveAndFlush(cart2))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    @DisplayName("Unique constraint uq_cart_item_sku prevents duplicate variant in same cart")
    void uniqueCartItemSku_enforced() {
        CartJpaEntity cart = new CartJpaEntity();
        cart.setCartId(UUID.randomUUID());
        cart.setUserId(testUserId);
        cart.setStatus(CartStatus.ACTIVE);
        cart.setCurrency("VND");
        cart.setSubtotal(BigDecimal.ZERO);
        cart.setTaxAmount(BigDecimal.ZERO);
        cart.setDiscountAmount(BigDecimal.ZERO);
        cart.setShippingFee(BigDecimal.ZERO);
        cart.setTotalAmount(BigDecimal.ZERO);
        cart.setCreatedAt(Instant.now());
        cart.setUpdatedAt(Instant.now());
        cartRepository.saveAndFlush(cart);

        UUID sharedSkuId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        CartItemJpaEntity item1 = new CartItemJpaEntity();
        item1.setCartItemId(UUID.randomUUID());
        item1.setCart(cart);
        item1.setProductId(productId);
        item1.setSkuId(sharedSkuId);
        item1.setSellerId(sellerId);
        item1.setQuantity(1);
        item1.setUnitPrice(BigDecimal.valueOf(10000));
        item1.setSubtotal(BigDecimal.valueOf(10000));
        item1.setCreatedAt(Instant.now());
        item1.setUpdatedAt(Instant.now());
        cartItemRepository.saveAndFlush(item1);

        CartItemJpaEntity item2 = new CartItemJpaEntity();
        item2.setCartItemId(UUID.randomUUID());
        item2.setCart(cart);
        item2.setProductId(productId);
        item2.setSkuId(sharedSkuId);
        item2.setSellerId(sellerId);
        item2.setQuantity(2);
        item2.setUnitPrice(BigDecimal.valueOf(10000));
        item2.setSubtotal(BigDecimal.valueOf(20000));
        item2.setCreatedAt(Instant.now());
        item2.setUpdatedAt(Instant.now());

        assertThatThrownBy(() -> cartItemRepository.saveAndFlush(item2))
                .isInstanceOf(DataIntegrityViolationException.class);
    }
}
