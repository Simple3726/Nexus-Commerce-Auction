package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.AddToCartRequest;
import com.nexus.commerce.application.dto.request.UpdateCartItemRequest;
import com.nexus.commerce.application.dto.response.AddToCartResponse;
import com.nexus.commerce.application.dto.response.CartItemResponse;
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
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class CartApplicationService {

    private final CartRepositoryPort cartRepositoryPort;
    private final CatalogClientPort catalogClientPort;
    private final CartCreationHelper cartCreationHelper;

    /**
     * UC-CS-05: View Cart.
     * Read-only operation: does NOT modify or persist Cart data in DB, does NOT update updated_at.
     * Uses latest Catalog price to calculate in-memory display pricing per architectural decision (Option B).
     */
    @Transactional(readOnly = true)
    public CartResponse getCart(UUID userId) {
        if (userId == null) {
            throw new BusinessException(CommerceErrorCode.CART_NOT_FOUND, "User ID is required");
        }

        Optional<Cart> optionalCart = cartRepositoryPort.findActiveByUserId(userId);
        if (optionalCart.isEmpty()) {
            return new CartResponse(Collections.emptyList(), BigDecimal.ZERO, "VND");
        }

        Cart cart = optionalCart.get();
        List<CartItemResponse> itemResponses = new ArrayList<>();
        BigDecimal displaySubtotal = BigDecimal.ZERO;

        for (CartItem item : cart.getItems()) {
            Optional<CatalogVariantDetails> latestVariant = catalogClientPort.getVariantDetailsById(
                    item.getProductId(), item.getSkuId());

            if (latestVariant.isEmpty() || latestVariant.get().price() == null) {
                log.warn("Price information is unavailable from Catalog for variant {} product {}",
                        item.getSkuId(), item.getProductId());
                if (cart.getItems().size() > 1) {
                    continue;
                }
                throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE,
                        "Current price information is unavailable from Catalog service");
            }

            BigDecimal currentPrice = latestVariant.get().price();
            itemResponses.add(new CartItemResponse(
                    item.getCartItemId(),
                    item.getProductId(),
                    item.getQuantity(),
                    currentPrice,
                    cart.getCurrency(),
                    item.getSkuId(),
                    latestVariant.get().sku()
            ));

            displaySubtotal = displaySubtotal.add(
                    currentPrice.multiply(BigDecimal.valueOf(item.getQuantity()))
            );
        }

        if (itemResponses.isEmpty() && !cart.getItems().isEmpty()) {
            throw new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE,
                    "Current price information is unavailable from Catalog service");
        }

        // Return calculated in-memory view without saving or modifying the cart in the database
        return new CartResponse(itemResponses, displaySubtotal, cart.getCurrency());
    }

    @Transactional
    public AddToCartResponse addToCart(UUID userId, AddToCartRequest request) {
        if (userId == null) {
            throw new BusinessException(CommerceErrorCode.CART_NOT_FOUND, "User ID is required");
        }

        // 1. Validate against Catalog service
        CatalogVariantDetails variantDetails = catalogClientPort.getVariantDetails(
                request.productId(), request.sku());

        if (!request.productId().equals(variantDetails.productId())) {
            throw new BusinessException(CommerceErrorCode.VARIANT_NOT_MATCH_PRODUCT);
        }

        if (!"ACTIVE".equalsIgnoreCase(variantDetails.productStatus())) {
            throw new BusinessException(CommerceErrorCode.PRODUCT_NOT_AVAILABLE,
                    "Product is not active or available for purchase");
        }

        if (!"ACTIVE".equalsIgnoreCase(variantDetails.variantStatus())) {
            throw new BusinessException(CommerceErrorCode.VARIANT_NOT_FOUND,
                    "Product variant is not active");
        }

        // 2. Fetch or create active cart with lock to prevent race conditions
        Cart cart = getOrCreateActiveCartWithLock(userId);

        // 3. Add item and recalculate
        cart.addItem(
                request.productId(),
                variantDetails.skuId(),
                variantDetails.sellerId(),
                request.quantity(),
                variantDetails.price()
        );

        cart = cartRepositoryPort.save(cart);

        return new AddToCartResponse(cart.getCartCount());
    }

    @Transactional
    public UpdateCartItemResponse updateCartItem(UUID userId, UUID cartItemId, UpdateCartItemRequest request) {
        if (userId == null || cartItemId == null) {
            throw new BusinessException(CommerceErrorCode.CART_ITEM_NOT_FOUND);
        }

        Cart cart = cartRepositoryPort.findActiveCartByItemId(cartItemId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.CART_ITEM_NOT_FOUND));

        if (!userId.equals(cart.getUserId()) || cart.getStatus() != CartStatus.ACTIVE) {
            throw new BusinessException(CommerceErrorCode.CART_ITEM_NOT_FOUND);
        }

        cart.updateItemQuantity(cartItemId, request.quantity());
        cart = cartRepositoryPort.save(cart);

        return new UpdateCartItemResponse(cart.getSubtotal());
    }

    @Transactional
    public void removeCartItem(UUID userId, UUID cartItemId) {
        if (userId == null || cartItemId == null) {
            throw new BusinessException(CommerceErrorCode.CART_ITEM_NOT_FOUND);
        }

        Cart cart = cartRepositoryPort.findActiveCartByItemId(cartItemId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.CART_ITEM_NOT_FOUND));

        if (!userId.equals(cart.getUserId()) || cart.getStatus() != CartStatus.ACTIVE) {
            throw new BusinessException(CommerceErrorCode.CART_ITEM_NOT_FOUND);
        }

        cart.removeItem(cartItemId);
        cartRepositoryPort.deleteCartItem(cartItemId);
        cartRepositoryPort.save(cart);
    }

    private Cart getOrCreateActiveCartWithLock(UUID userId) {
        Optional<Cart> existing = cartRepositoryPort.findActiveByUserIdWithLock(userId);
        if (existing.isPresent()) {
            return existing.get();
        }
        try {
            cartCreationHelper.createCartInNewTransaction(userId);
        } catch (DataIntegrityViolationException ex) {
            log.info("Concurrent cart creation detected for user {}", userId);
        }

        return cartRepositoryPort.findActiveByUserIdWithLock(userId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.INTERNAL_ERROR,
                        "Failed to resolve active cart"));
    }
}
