package com.nexus.catalog.application.port;

import java.util.UUID;

/**
 * Verifies an administrator-selected product owner against the authoritative
 * User Service. Implementations must fail closed when that service cannot be
 * consulted.
 */
public interface SellerVerificationService {

    void requireActiveSeller(UUID sellerId, String actorAccessToken);
}
