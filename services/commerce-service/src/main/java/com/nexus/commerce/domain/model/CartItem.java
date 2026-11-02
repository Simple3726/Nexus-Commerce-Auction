package com.nexus.commerce.domain.model;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public class CartItem {
    private UUID cartItemId;
    private UUID cartId;
    private UUID productId;
    private UUID skuId;
    private UUID sellerId;
    private int quantity;
    private BigDecimal unitPrice;
    private BigDecimal subtotal;
    private Instant createdAt;
    private Instant updatedAt;

    public CartItem(UUID cartItemId, UUID cartId, UUID productId, UUID skuId, UUID sellerId,
                    int quantity, BigDecimal unitPrice, BigDecimal subtotal,
                    Instant createdAt, Instant updatedAt) {
        if (quantity <= 0) {
            throw new BusinessException(CommerceErrorCode.INVALID_QUANTITY);
        }
        if (unitPrice == null || unitPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Unit price must not be null or negative");
        }
        this.cartItemId = cartItemId != null ? cartItemId : UUID.randomUUID();
        this.cartId = cartId;
        this.productId = productId;
        this.skuId = skuId;
        this.sellerId = sellerId;
        this.quantity = quantity;
        this.unitPrice = unitPrice;
        this.subtotal = subtotal != null ? subtotal : unitPrice.multiply(BigDecimal.valueOf(quantity));
        this.createdAt = createdAt != null ? createdAt : Instant.now();
        this.updatedAt = updatedAt != null ? updatedAt : Instant.now();
    }

    public static CartItem create(UUID cartId, UUID productId, UUID skuId, UUID sellerId,
                                  int quantity, BigDecimal unitPrice) {
        return new CartItem(
                UUID.randomUUID(),
                cartId,
                productId,
                skuId,
                sellerId,
                quantity,
                unitPrice,
                unitPrice.multiply(BigDecimal.valueOf(quantity)),
                Instant.now(),
                Instant.now()
        );
    }

    public void addQuantity(int amount) {
        if (amount <= 0) {
            throw new BusinessException(CommerceErrorCode.INVALID_QUANTITY);
        }
        this.quantity += amount;
        this.subtotal = this.unitPrice.multiply(BigDecimal.valueOf(this.quantity));
        this.updatedAt = Instant.now();
    }

    public void updateQuantity(int newQuantity) {
        if (newQuantity <= 0) {
            throw new BusinessException(CommerceErrorCode.INVALID_QUANTITY);
        }
        this.quantity = newQuantity;
        this.subtotal = this.unitPrice.multiply(BigDecimal.valueOf(this.quantity));
        this.updatedAt = Instant.now();
    }

    public void updateUnitPrice(BigDecimal newPrice) {
        if (newPrice != null && newPrice.compareTo(BigDecimal.ZERO) >= 0) {
            this.unitPrice = newPrice;
            this.subtotal = this.unitPrice.multiply(BigDecimal.valueOf(this.quantity));
            this.updatedAt = Instant.now();
        }
    }

    public UUID getCartItemId() {
        return cartItemId;
    }

    public UUID getCartId() {
        return cartId;
    }

    public UUID getProductId() {
        return productId;
    }

    public UUID getSkuId() {
        return skuId;
    }

    public UUID getSellerId() {
        return sellerId;
    }

    public int getQuantity() {
        return quantity;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public BigDecimal getSubtotal() {
        return subtotal;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
