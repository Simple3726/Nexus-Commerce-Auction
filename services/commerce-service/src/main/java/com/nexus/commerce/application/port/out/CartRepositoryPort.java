package com.nexus.commerce.application.port.out;

import com.nexus.commerce.domain.model.Cart;
import java.util.Optional;
import java.util.UUID;

public interface CartRepositoryPort {
    Optional<Cart> findActiveByUserId(UUID userId);
    Optional<Cart> findActiveByUserIdWithLock(UUID userId);
    Cart save(Cart cart);
    Optional<Cart> findActiveCartByItemId(UUID cartItemId);
    void deleteCartItem(UUID cartItemId);
    Optional<Cart> findById(UUID cartId);
    Optional<Cart> findByIdWithLock(UUID cartId);
}
