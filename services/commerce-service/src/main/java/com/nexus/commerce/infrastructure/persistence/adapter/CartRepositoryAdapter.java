package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.domain.model.Cart;
import com.nexus.commerce.domain.model.CartItem;
import com.nexus.commerce.infrastructure.persistence.entity.CartItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CartJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartItemRepository;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
public class CartRepositoryAdapter implements CartRepositoryPort {

    private final SpringDataCartRepository cartRepository;
    private final SpringDataCartItemRepository cartItemRepository;

    @Override
    public Optional<Cart> findActiveByUserId(UUID userId) {
        return cartRepository.findActiveByUserId(userId).map(this::toDomain);
    }

    @Override
    public Optional<Cart> findActiveByUserIdWithLock(UUID userId) {
        return cartRepository.findActiveByUserIdWithLock(userId).map(this::toDomain);
    }

    @Override
    public Cart save(Cart domainCart) {
        CartJpaEntity entity = cartRepository.findById(domainCart.getCartId())
                .orElseGet(CartJpaEntity::new);

        entity.setCartId(domainCart.getCartId());
        entity.setUserId(domainCart.getUserId());
        entity.setGuestToken(domainCart.getGuestToken());
        entity.setStatus(domainCart.getStatus());
        entity.setCurrency(domainCart.getCurrency());
        entity.setSubtotal(domainCart.getSubtotal());
        entity.setTaxAmount(domainCart.getTaxAmount());
        entity.setDiscountAmount(domainCart.getDiscountAmount());
        entity.setShippingFee(domainCart.getShippingFee());
        entity.setTotalAmount(domainCart.getTotalAmount());
        entity.setExpiresAt(domainCart.getExpiresAt());
        entity.setCreatedAt(domainCart.getCreatedAt());
        entity.setUpdatedAt(domainCart.getUpdatedAt());

        Map<UUID, CartItemJpaEntity> existingItemsMap = entity.getItems().stream()
                .collect(Collectors.toMap(CartItemJpaEntity::getCartItemId, Function.identity()));

        Set<UUID> domainItemIds = new HashSet<>();
        for (CartItem domainItem : domainCart.getItems()) {
            domainItemIds.add(domainItem.getCartItemId());
            CartItemJpaEntity itemEntity = existingItemsMap.get(domainItem.getCartItemId());
            if (itemEntity == null) {
                itemEntity = new CartItemJpaEntity();
                itemEntity.setCartItemId(domainItem.getCartItemId());
                itemEntity.setCart(entity);
                itemEntity.setProductId(domainItem.getProductId());
                itemEntity.setSkuId(domainItem.getSkuId());
                itemEntity.setSellerId(domainItem.getSellerId());
                itemEntity.setQuantity(domainItem.getQuantity());
                itemEntity.setUnitPrice(domainItem.getUnitPrice());
                itemEntity.setSubtotal(domainItem.getSubtotal());
                itemEntity.setCreatedAt(domainItem.getCreatedAt());
                itemEntity.setUpdatedAt(domainItem.getUpdatedAt());
                entity.getItems().add(itemEntity);
            } else {
                itemEntity.setQuantity(domainItem.getQuantity());
                itemEntity.setUnitPrice(domainItem.getUnitPrice());
                itemEntity.setSubtotal(domainItem.getSubtotal());
                itemEntity.setUpdatedAt(domainItem.getUpdatedAt());
            }
        }

        // Remove items not in domain
        entity.getItems().removeIf(item -> !domainItemIds.contains(item.getCartItemId()));

        CartJpaEntity saved = cartRepository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<Cart> findActiveCartByItemId(UUID cartItemId) {
        return cartRepository.findActiveCartByItemId(cartItemId).map(this::toDomain);
    }

    @Override
    public void deleteCartItem(UUID cartItemId) {
        cartItemRepository.deleteById(cartItemId);
    }

    @Override
    public Optional<Cart> findById(UUID cartId) {
        return cartRepository.findById(cartId).map(this::toDomain);
    }

    @Override
    public Optional<Cart> findByIdWithLock(UUID cartId) {
        return cartRepository.findByIdWithLock(cartId).map(this::toDomain);
    }

    private Cart toDomain(CartJpaEntity entity) {
        List<CartItem> domainItems = entity.getItems().stream()
                .map(i -> new CartItem(
                        i.getCartItemId(),
                        entity.getCartId(),
                        i.getProductId(),
                        i.getSkuId(),
                        i.getSellerId(),
                        i.getQuantity(),
                        i.getUnitPrice(),
                        i.getSubtotal(),
                        i.getCreatedAt(),
                        i.getUpdatedAt()
                ))
                .toList();

        return new Cart(
                entity.getCartId(),
                entity.getUserId(),
                entity.getGuestToken(),
                entity.getStatus(),
                entity.getCurrency(),
                entity.getSubtotal(),
                entity.getTaxAmount(),
                entity.getDiscountAmount(),
                entity.getShippingFee(),
                entity.getTotalAmount(),
                entity.getExpiresAt(),
                entity.getCreatedAt(),
                entity.getUpdatedAt(),
                domainItems
        );
    }
}
