package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.AddToCartRequest;
import com.nexus.commerce.application.dto.request.UpdateCartItemRequest;
import com.nexus.commerce.application.dto.response.AddToCartResponse;
import com.nexus.commerce.application.dto.response.CartResponse;
import com.nexus.commerce.application.dto.response.UpdateCartItemResponse;
import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogVariantDetails;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Cart;
import com.nexus.commerce.domain.model.CartItem;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CartApplicationServiceTest {

    @Mock
    private CartRepositoryPort cartRepositoryPort;

    @Mock
    private CatalogClientPort catalogClientPort;

    @Mock
    private CartCreationHelper cartCreationHelper;

    @InjectMocks
    private CartApplicationService cartApplicationService;

    private UUID userId;
    private UUID productId;
    private UUID skuId;
    private UUID sellerId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        productId = UUID.randomUUID();
        skuId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
    }

    @Test
    @DisplayName("GET Cart returns empty cart without creating record in DB when user has no active cart")
    void getCart_whenNoActiveCart_returnsEmptyCart_andNeverSavesToDb() {
        when(cartRepositoryPort.findActiveByUserId(userId)).thenReturn(Optional.empty());

        CartResponse response = cartApplicationService.getCart(userId);

        assertThat(response).isNotNull();
        assertThat(response.items()).isEmpty();
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(response.currency()).isEqualTo("VND");
        verify(cartRepositoryPort, never()).save(any());
        verify(cartCreationHelper, never()).createCartInNewTransaction(any());
    }

    @Test
    @DisplayName("GET Cart uses latest Catalog price for in-memory display without mutating stored DB cart")
    void getCart_usesLatestCatalogPriceForDisplay_withoutMutatingStoredCart() {
        Cart cart = Cart.createNewActive(userId);
        // Stored snapshot price in DB is 100,000 VND
        CartItem item = cart.addItem(productId, skuId, sellerId, 2, BigDecimal.valueOf(100000));
        when(cartRepositoryPort.findActiveByUserId(userId)).thenReturn(Optional.of(cart));

        // Catalog live price is 120,000 VND
        CatalogVariantDetails updatedVariant = new CatalogVariantDetails(
                productId, skuId, sellerId, "SKU-01", BigDecimal.valueOf(120000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetailsById(productId, skuId)).thenReturn(Optional.of(updatedVariant));

        CartResponse response = cartApplicationService.getCart(userId);

        // 1. Response displays fresh live Catalog price & updated display subtotal
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).price()).isEqualByComparingTo(BigDecimal.valueOf(120000));
        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(240000));

        // 2. Underlying entity in DB snapshot is NOT modified, save is NEVER called
        assertThat(item.getUnitPrice()).isEqualByComparingTo(BigDecimal.valueOf(100000));
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        verify(cartRepositoryPort, never()).save(any());
    }

    @Test
    @DisplayName("GET Cart fails with CATALOG_SERVICE_UNAVAILABLE when live price cannot be retrieved")
    void getCart_throwsCatalogUnavailable_whenCatalogPriceCannotBeRetrieved() {
        Cart cart = Cart.createNewActive(userId);
        cart.addItem(productId, skuId, sellerId, 1, BigDecimal.valueOf(100000));
        when(cartRepositoryPort.findActiveByUserId(userId)).thenReturn(Optional.of(cart));

        // Catalog returns empty or unavailable
        when(catalogClientPort.getVariantDetailsById(productId, skuId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> cartApplicationService.getCart(userId))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE);

        verify(cartRepositoryPort, never()).save(any());
    }

    @Test
    @DisplayName("addToCart successfully adds new item and returns cart_count")
    void addToCart_newItem_success() {
        AddToCartRequest request = new AddToCartRequest(productId, "NX-AUD-8821", 2);
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId, skuId, sellerId, "NX-AUD-8821", BigDecimal.valueOf(8500000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetails(productId, "NX-AUD-8821")).thenReturn(variantDetails);

        Cart cart = Cart.createNewActive(userId);
        when(cartRepositoryPort.findActiveByUserIdWithLock(userId)).thenReturn(Optional.of(cart));
        when(cartRepositoryPort.save(any(Cart.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AddToCartResponse response = cartApplicationService.addToCart(userId, request);

        assertThat(response.cartCount()).isEqualTo(2);
        assertThat(cart.getItems()).hasSize(1);
        assertThat(cart.getItems().get(0).getSkuId()).isEqualTo(skuId);
        assertThat(cart.getItems().get(0).getUnitPrice()).isEqualByComparingTo(BigDecimal.valueOf(8500000));
        verify(cartRepositoryPort).save(cart);
    }

    @Test
    @DisplayName("addToCart aggregates quantity when variant already in cart")
    void addToCart_existingVariant_aggregatesQuantity() {
        AddToCartRequest request = new AddToCartRequest(productId, "NX-AUD-8821", 3);
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId, skuId, sellerId, "NX-AUD-8821", BigDecimal.valueOf(8500000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetails(productId, "NX-AUD-8821")).thenReturn(variantDetails);

        Cart cart = Cart.createNewActive(userId);
        cart.addItem(productId, skuId, sellerId, 2, BigDecimal.valueOf(8500000));
        when(cartRepositoryPort.findActiveByUserIdWithLock(userId)).thenReturn(Optional.of(cart));
        when(cartRepositoryPort.save(any(Cart.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AddToCartResponse response = cartApplicationService.addToCart(userId, request);

        assertThat(response.cartCount()).isEqualTo(5);
        assertThat(cart.getItems()).hasSize(1);
        assertThat(cart.getItems().get(0).getQuantity()).isEqualTo(5);
    }

    @Test
    @DisplayName("addToCart throws PRODUCT_NOT_AVAILABLE when product is inactive")
    void addToCart_productInactive_throwsException() {
        AddToCartRequest request = new AddToCartRequest(productId, "NX-AUD-8821", 1);
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId, skuId, sellerId, "NX-AUD-8821", BigDecimal.valueOf(8500000), "VND", "INACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetails(productId, "NX-AUD-8821")).thenReturn(variantDetails);

        assertThatThrownBy(() -> cartApplicationService.addToCart(userId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.PRODUCT_NOT_AVAILABLE);

        verify(cartRepositoryPort, never()).save(any());
    }

    @Test
    @DisplayName("addToCart throws VARIANT_NOT_FOUND when variant is inactive")
    void addToCart_variantInactive_throwsException() {
        AddToCartRequest request = new AddToCartRequest(productId, "NX-AUD-8821", 1);
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId, skuId, sellerId, "NX-AUD-8821", BigDecimal.valueOf(8500000), "VND", "ACTIVE", "INACTIVE"
        );
        when(catalogClientPort.getVariantDetails(productId, "NX-AUD-8821")).thenReturn(variantDetails);

        assertThatThrownBy(() -> cartApplicationService.addToCart(userId, request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.VARIANT_NOT_FOUND);

        verify(cartRepositoryPort, never()).save(any());
    }

    @Test
    @DisplayName("addToCart handles concurrent first-time cart creation safely using isolated transaction")
    void addToCart_concurrentCartCreation_recoversGracefully() {
        AddToCartRequest request = new AddToCartRequest(productId, "NX-AUD-8821", 1);
        CatalogVariantDetails variantDetails = new CatalogVariantDetails(
                productId, skuId, sellerId, "NX-AUD-8821", BigDecimal.valueOf(8500000), "VND", "ACTIVE", "ACTIVE"
        );
        when(catalogClientPort.getVariantDetails(productId, "NX-AUD-8821")).thenReturn(variantDetails);

        // First attempt to find returns empty, second attempt (after concurrent create) returns active cart
        when(cartRepositoryPort.findActiveByUserIdWithLock(userId))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(Cart.createNewActive(userId)));

        // cartCreationHelper throws DataIntegrityViolationException due to concurrent creation
        when(cartCreationHelper.createCartInNewTransaction(userId))
                .thenThrow(new DataIntegrityViolationException("ux_cart_one_active_per_user"));

        when(cartRepositoryPort.save(any(Cart.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AddToCartResponse response = cartApplicationService.addToCart(userId, request);

        assertThat(response.cartCount()).isEqualTo(1);
        verify(cartCreationHelper).createCartInNewTransaction(userId);
    }

    @Test
    @DisplayName("updateCartItem successfully updates quantity and returns new subtotal")
    void updateCartItem_success() {
        Cart cart = Cart.createNewActive(userId);
        CartItem item = cart.addItem(productId, skuId, sellerId, 1, BigDecimal.valueOf(8500000));
        UUID itemId = item.getCartItemId();

        when(cartRepositoryPort.findActiveCartByItemId(itemId)).thenReturn(Optional.of(cart));
        when(cartRepositoryPort.save(any(Cart.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UpdateCartItemResponse response = cartApplicationService.updateCartItem(
                userId, itemId, new UpdateCartItemRequest(2));

        assertThat(response.subtotal()).isEqualByComparingTo(BigDecimal.valueOf(17000000));
        assertThat(item.getQuantity()).isEqualTo(2);
    }

    @Test
    @DisplayName("updateCartItem throws CART_ITEM_NOT_FOUND when item belongs to another user")
    void updateCartItem_ownershipMismatch_throwsNotFound() {
        UUID anotherUser = UUID.randomUUID();
        Cart cart = Cart.createNewActive(anotherUser);
        CartItem item = cart.addItem(productId, skuId, sellerId, 1, BigDecimal.valueOf(8500000));
        UUID itemId = item.getCartItemId();

        when(cartRepositoryPort.findActiveCartByItemId(itemId)).thenReturn(Optional.of(cart));

        assertThatThrownBy(() -> cartApplicationService.updateCartItem(userId, itemId, new UpdateCartItemRequest(2)))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CART_ITEM_NOT_FOUND);

        verify(cartRepositoryPort, never()).save(any());
    }

    @Test
    @DisplayName("removeCartItem successfully removes item and updates cart")
    void removeCartItem_success() {
        Cart cart = Cart.createNewActive(userId);
        CartItem item = cart.addItem(productId, skuId, sellerId, 1, BigDecimal.valueOf(8500000));
        UUID itemId = item.getCartItemId();

        when(cartRepositoryPort.findActiveCartByItemId(itemId)).thenReturn(Optional.of(cart));

        cartApplicationService.removeCartItem(userId, itemId);

        assertThat(cart.getItems()).isEmpty();
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.ZERO);
        verify(cartRepositoryPort).deleteCartItem(itemId);
        verify(cartRepositoryPort).save(cart);
    }

    @Test
    @DisplayName("removeCartItem retaining last item keeps Cart ACTIVE with subtotal 0")
    void removeCartItem_lastItem_retainsActiveCartWithZeroTotals() {
        Cart cart = Cart.createNewActive(userId);
        CartItem item = cart.addItem(productId, skuId, sellerId, 1, BigDecimal.valueOf(500000));
        UUID itemId = item.getCartItemId();

        when(cartRepositoryPort.findActiveCartByItemId(itemId)).thenReturn(Optional.of(cart));

        cartApplicationService.removeCartItem(userId, itemId);

        assertThat(cart.getStatus()).isEqualTo(CartStatus.ACTIVE);
        assertThat(cart.getItems()).isEmpty();
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(cart.getTotalAmount()).isEqualByComparingTo(BigDecimal.ZERO);
        verify(cartRepositoryPort).deleteCartItem(itemId);
        verify(cartRepositoryPort).save(cart);
    }

    @Test
    @DisplayName("removeCartItem throws CART_ITEM_NOT_FOUND when item belongs to another user")
    void removeCartItem_ownershipMismatch_throwsNotFound() {
        UUID anotherUser = UUID.randomUUID();
        Cart cart = Cart.createNewActive(anotherUser);
        CartItem item = cart.addItem(productId, skuId, sellerId, 1, BigDecimal.valueOf(8500000));
        UUID itemId = item.getCartItemId();

        when(cartRepositoryPort.findActiveCartByItemId(itemId)).thenReturn(Optional.of(cart));

        assertThatThrownBy(() -> cartApplicationService.removeCartItem(userId, itemId))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CART_ITEM_NOT_FOUND);

        verify(cartRepositoryPort, never()).deleteCartItem(any());
        verify(cartRepositoryPort, never()).save(any());
    }
}
