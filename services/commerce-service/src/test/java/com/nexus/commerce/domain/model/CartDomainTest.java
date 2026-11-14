package com.nexus.commerce.domain.model;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CartDomainTest {

    @Test
    @DisplayName("createNewActive creates an active empty cart with VND currency and 0 subtotal")
    void createNewActive_shouldInitializeCorrectly() {
        UUID userId = UUID.randomUUID();
        Cart cart = Cart.createNewActive(userId);

        assertThat(cart.getCartId()).isNotNull();
        assertThat(cart.getUserId()).isEqualTo(userId);
        assertThat(cart.getStatus()).isEqualTo(CartStatus.ACTIVE);
        assertThat(cart.getCurrency()).isEqualTo("VND");
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(cart.getTotalAmount()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(cart.getItems()).isEmpty();
        assertThat(cart.getCartCount()).isEqualTo(0);
    }

    @Test
    @DisplayName("addItem adds new item and calculates subtotal and cart_count correctly")
    void addItem_shouldAddNewItemAndRecalculate() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        CartItem item = cart.addItem(productId, skuId, sellerId, 2, BigDecimal.valueOf(100000));

        assertThat(cart.getItems()).hasSize(1);
        assertThat(item.getQuantity()).isEqualTo(2);
        assertThat(item.getUnitPrice()).isEqualByComparingTo(BigDecimal.valueOf(100000));
        assertThat(item.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        assertThat(cart.getCartCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("addItem with same variant aggregates quantity and recalculates totals")
    void addItem_existingVariant_shouldAggregateQuantity() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        cart.addItem(productId, skuId, sellerId, 2, BigDecimal.valueOf(150000));
        cart.addItem(productId, skuId, sellerId, 3, BigDecimal.valueOf(150000));

        assertThat(cart.getItems()).hasSize(1);
        CartItem item = cart.getItems().get(0);
        assertThat(item.getQuantity()).isEqualTo(5);
        assertThat(item.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(750000));
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(750000));
        assertThat(cart.getCartCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("addItem with invalid quantity <= 0 throws BusinessException")
    void addItem_invalidQuantity_shouldThrowException() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        assertThatThrownBy(() -> cart.addItem(productId, skuId, sellerId, 0, BigDecimal.valueOf(100000)))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.INVALID_QUANTITY);

        assertThatThrownBy(() -> cart.addItem(productId, skuId, sellerId, -1, BigDecimal.valueOf(100000)))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.INVALID_QUANTITY);
    }

    @Test
    @DisplayName("updateItemQuantity updates quantity and recalculates subtotal")
    void updateItemQuantity_shouldUpdateAndRecalculate() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());
        CartItem item = cart.addItem(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), 1, BigDecimal.valueOf(250000));

        cart.updateItemQuantity(item.getCartItemId(), 4);

        assertThat(item.getQuantity()).isEqualTo(4);
        assertThat(item.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(1000000));
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(1000000));
        assertThat(cart.getCartCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("updateItemQuantity with non-existent item throws CART_ITEM_NOT_FOUND")
    void updateItemQuantity_notFound_shouldThrowException() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());

        assertThatThrownBy(() -> cart.updateItemQuantity(UUID.randomUUID(), 2))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.CART_ITEM_NOT_FOUND);
    }

    @Test
    @DisplayName("removeItem removes item and updates subtotal and cart_count")
    void removeItem_shouldRemoveAndRecalculate() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());
        CartItem item1 = cart.addItem(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), 2, BigDecimal.valueOf(100000));
        CartItem item2 = cart.addItem(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), 1, BigDecimal.valueOf(50000));

        assertThat(cart.getCartCount()).isEqualTo(2);
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(250000));

        cart.removeItem(item1.getCartItemId());

        assertThat(cart.getItems()).hasSize(1);
        assertThat(cart.getItems().get(0).getCartItemId()).isEqualTo(item2.getCartItemId());
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(50000));
        assertThat(cart.getCartCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("markConverted transitions ACTIVE cart to CONVERTED and updates updatedAt")
    void markConverted_activeCart_transitionsToConverted() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());
        Instant before = cart.getUpdatedAt();

        cart.markConverted();

        assertThat(cart.getStatus()).isEqualTo(CartStatus.CONVERTED);
        assertThat(cart.getUpdatedAt()).isAfterOrEqualTo(before);
    }

    @Test
    @DisplayName("markConverted on already CONVERTED cart is idempotent")
    void markConverted_alreadyConverted_isIdempotent() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());
        cart.markConverted();
        assertThat(cart.getStatus()).isEqualTo(CartStatus.CONVERTED);

        // Calling again should not throw
        cart.markConverted();
        assertThat(cart.getStatus()).isEqualTo(CartStatus.CONVERTED);
    }

    @Test
    @DisplayName("markConverted from invalid status throws IllegalStateException")
    void markConverted_invalidStatus_throwsIllegalStateException() {
        Cart cart = new Cart(
                UUID.randomUUID(), UUID.randomUUID(), null, CartStatus.EXPIRED, "VND",
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, null, Instant.now(), Instant.now(), null
        );

        assertThatThrownBy(cart::markConverted)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Cannot convert cart in status: EXPIRED");
    }

    @Test
    @DisplayName("getCartCount counts distinct productIds even with multiple SKUs and quantities")
    void getCartCount_multiSkuSameProduct_countsDistinctProducts() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());
        UUID productA = UUID.randomUUID();
        UUID productB = UUID.randomUUID();

        CartItem aSku1 = cart.addItem(productA, UUID.randomUUID(), UUID.randomUUID(), 2, BigDecimal.valueOf(100000));
        CartItem aSku2 = cart.addItem(productA, UUID.randomUUID(), UUID.randomUUID(), 5, BigDecimal.valueOf(120000));
        cart.addItem(productB, UUID.randomUUID(), UUID.randomUUID(), 3, BigDecimal.valueOf(200000));

        assertThat(cart.getItems()).hasSize(3);
        assertThat(cart.getCartCount()).isEqualTo(2);

        cart.removeItem(aSku1.getCartItemId());
        assertThat(cart.getCartCount()).isEqualTo(2);

        cart.removeItem(aSku2.getCartItemId());
        assertThat(cart.getCartCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("removeItemsByIds removes only purchased items and keeps remaining items and totals accurate")
    void removeItemsByIds_removesOnlyTargetedItems() {
        Cart cart = Cart.createNewActive(UUID.randomUUID());
        CartItem itemA = cart.addItem(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), 2, BigDecimal.valueOf(100000));
        CartItem itemB = cart.addItem(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), 3, BigDecimal.valueOf(150000));

        boolean removed = cart.removeItemsByIds(List.of(itemA.getCartItemId()));

        assertThat(removed).isTrue();
        assertThat(cart.getItems()).hasSize(1);
        assertThat(cart.getItems().get(0).getCartItemId()).isEqualTo(itemB.getCartItemId());
        assertThat(cart.getItems().get(0).getQuantity()).isEqualTo(3);
        assertThat(cart.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(450000));
        assertThat(cart.getStatus()).isEqualTo(CartStatus.ACTIVE);
    }
}
