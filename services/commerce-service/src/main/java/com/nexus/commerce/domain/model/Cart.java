package com.nexus.commerce.domain.model;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public class Cart {
    private UUID cartId;
    private UUID userId;
    private String guestToken;
    private CartStatus status;
    private String currency;
    private BigDecimal subtotal;
    private BigDecimal taxAmount;
    private BigDecimal discountAmount;
    private BigDecimal shippingFee;
    private BigDecimal totalAmount;
    private Instant expiresAt;
    private Instant createdAt;
    private Instant updatedAt;
    private final List<CartItem> items = new ArrayList<>();

    public Cart(UUID cartId, UUID userId, String guestToken, CartStatus status, String currency,
                BigDecimal subtotal, BigDecimal taxAmount, BigDecimal discountAmount,
                BigDecimal shippingFee, BigDecimal totalAmount, Instant expiresAt,
                Instant createdAt, Instant updatedAt, List<CartItem> items) {
        this.cartId = cartId != null ? cartId : UUID.randomUUID();
        this.userId = userId;
        this.guestToken = guestToken;
        this.status = status != null ? status : CartStatus.ACTIVE;
        this.currency = currency != null ? currency : "VND";
        this.subtotal = subtotal != null ? subtotal : BigDecimal.ZERO;
        this.taxAmount = taxAmount != null ? taxAmount : BigDecimal.ZERO;
        this.discountAmount = discountAmount != null ? discountAmount : BigDecimal.ZERO;
        this.shippingFee = shippingFee != null ? shippingFee : BigDecimal.ZERO;
        this.totalAmount = totalAmount != null ? totalAmount : BigDecimal.ZERO;
        this.expiresAt = expiresAt;
        this.createdAt = createdAt != null ? createdAt : Instant.now();
        this.updatedAt = updatedAt != null ? updatedAt : Instant.now();
        if (items != null) {
            this.items.addAll(items);
        }
    }

    public static Cart createNewActive(UUID userId) {
        Cart cart = new Cart(
                UUID.randomUUID(),
                userId,
                null,
                CartStatus.ACTIVE,
                "VND",
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                null,
                Instant.now(),
                Instant.now(),
                Collections.emptyList()
        );
        return cart;
    }

    public void recalculateTotals() {
        this.subtotal = this.items.stream()
                .map(CartItem::getSubtotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        this.totalAmount = this.subtotal
                .add(this.taxAmount != null ? this.taxAmount : BigDecimal.ZERO)
                .add(this.shippingFee != null ? this.shippingFee : BigDecimal.ZERO)
                .subtract(this.discountAmount != null ? this.discountAmount : BigDecimal.ZERO);
        if (this.totalAmount.compareTo(BigDecimal.ZERO) < 0) {
            this.totalAmount = BigDecimal.ZERO;
        }
        this.updatedAt = Instant.now();
    }

    public CartItem addItem(UUID productId, UUID skuId, UUID sellerId, int quantity, BigDecimal unitPrice) {
        if (quantity <= 0) {
            throw new BusinessException(CommerceErrorCode.INVALID_QUANTITY);
        }
        Optional<CartItem> existing = findItemBySkuId(skuId);
        CartItem item;
        if (existing.isPresent()) {
            item = existing.get();
            item.addQuantity(quantity);
        } else {
            item = CartItem.create(this.cartId, productId, skuId, sellerId, quantity, unitPrice);
            this.items.add(item);
        }
        recalculateTotals();
        return item;
    }

    public CartItem updateItemQuantity(UUID cartItemId, int newQuantity) {
        if (newQuantity <= 0) {
            throw new BusinessException(CommerceErrorCode.INVALID_QUANTITY);
        }
        CartItem item = findItemById(cartItemId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.CART_ITEM_NOT_FOUND));
        item.updateQuantity(newQuantity);
        recalculateTotals();
        return item;
    }

    public void removeItem(UUID cartItemId) {
        CartItem item = findItemById(cartItemId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.CART_ITEM_NOT_FOUND));
        this.items.remove(item);
        recalculateTotals();
    }

    public Optional<CartItem> findItemById(UUID cartItemId) {
        return this.items.stream()
                .filter(i -> i.getCartItemId().equals(cartItemId))
                .findFirst();
    }

    public Optional<CartItem> findItemBySkuId(UUID skuId) {
        return this.items.stream()
                .filter(i -> i.getSkuId().equals(skuId))
                .findFirst();
    }

    public int getCartCount() {
        return (int) this.items.stream()
                .map(item -> item.getProductId() != null ? item.getProductId() : item.getCartItemId())
                .filter(java.util.Objects::nonNull)
                .distinct()
                .count();
    }

    /** Removes only the purchased/checked-out items and recalculates cart totals. */
    public boolean removeItemsByIds(java.util.Collection<UUID> cartItemIds) {
        if (cartItemIds == null || cartItemIds.isEmpty()) {
            return false;
        }
        boolean removed = this.items.removeIf(item -> cartItemIds.contains(item.getCartItemId()));
        if (removed) {
            recalculateTotals();
        }
        return removed;
    }

    public void markConverted() {
        if (this.status == CartStatus.CONVERTED) {
            return;
        }
        if (this.status != CartStatus.ACTIVE && this.status != CartStatus.CHECKOUT) {
            throw new IllegalStateException("Cannot convert cart in status: " + this.status);
        }
        this.status = CartStatus.CONVERTED;
        this.updatedAt = Instant.now();
    }

    public UUID getCartId() {
        return cartId;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getGuestToken() {
        return guestToken;
    }

    public CartStatus getStatus() {
        return status;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getSubtotal() {
        return subtotal;
    }

    public BigDecimal getTaxAmount() {
        return taxAmount;
    }

    public BigDecimal getDiscountAmount() {
        return discountAmount;
    }

    public BigDecimal getShippingFee() {
        return shippingFee;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public List<CartItem> getItems() {
        return Collections.unmodifiableList(items);
    }
}
