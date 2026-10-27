package com.nexus.catalog.application.dto.response;

import java.time.Instant;
import java.util.UUID;

/** Internal result of a Product Hide moderation transition. */
public record ProductHideStateResponse(
        UUID productId,
        boolean hidden,
        UUID hiddenBy,
        Instant hiddenAt,
        String hideReason,
        UUID unhiddenBy,
        Instant unhiddenAt,
        String unhideReason,
        Long version
) {
}
