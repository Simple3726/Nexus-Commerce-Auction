package com.nexus.user.domain.model.address;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Server-minted challenge metadata returned when an address requires Shopee-style map pin confirmation.
 */
public record PinConfirmationChallengeData(
        BigDecimal suggestedLatitude,
        BigDecimal suggestedLongitude,
        GeoBoundingBox viewport,
        int maxPinDriftMeters,
        String reasonCode,
        String pinConfirmationToken,
        Instant expiresAt
) {
}
