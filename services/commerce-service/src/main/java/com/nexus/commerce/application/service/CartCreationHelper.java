package com.nexus.commerce.application.service;

import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.domain.model.Cart;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Component
@RequiredArgsConstructor
public class CartCreationHelper {

    private final CartRepositoryPort cartRepositoryPort;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Cart createCartInNewTransaction(UUID userId) {
        Cart newCart = Cart.createNewActive(userId);
        return cartRepositoryPort.save(newCart);
    }
}
