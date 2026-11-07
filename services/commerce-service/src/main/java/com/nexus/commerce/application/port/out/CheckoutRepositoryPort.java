package com.nexus.commerce.application.port.out;

import com.nexus.commerce.domain.model.Checkout;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface CheckoutRepositoryPort {

    Checkout save(Checkout checkout);

    Checkout saveAndFlush(Checkout checkout);

    Optional<Checkout> findById(UUID checkoutId);

    Optional<Checkout> findByIdWithLock(UUID checkoutId);

    Optional<Checkout> findOpenByCartId(UUID cartId);

    Optional<Checkout> findByIdempotencyKey(String idempotencyKey);

    boolean markExpiredIfOpen(UUID checkoutId, Instant now);
}

