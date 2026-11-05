package com.nexus.commerce.application.service;

import com.nexus.commerce.application.port.out.CheckoutRepositoryPort;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class CheckoutExpirationHelper {

    private final CheckoutRepositoryPort checkoutRepositoryPort;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markExpiredInSeparateTransaction(UUID checkoutId) {
        checkoutRepositoryPort.findById(checkoutId).ifPresent(c -> {
            if (c.isOpen() && c.isExpired()) {
                c.markExpired();
                checkoutRepositoryPort.save(c);
                log.info("Marked checkout {} as EXPIRED in separate transaction", checkoutId);
            } else {
                log.info("Checkout {} is not open or not expired (status: {}), skipping domain expiration",
                        checkoutId, c.getStatus());
            }
        });
        checkoutRepositoryPort.markExpiredIfOpen(checkoutId, Instant.now());
    }
}

