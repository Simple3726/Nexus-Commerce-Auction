package com.nexus.user.domain.event;

import java.time.Instant;
import java.util.UUID;

public record SellerRegistrationSubmitted(
        String eventId,
        String eventType,
        Instant occurredAt,
        String traceId,
        UUID registrationId,
        UUID userId,
        String storeName,
        String storeSlug,
        String taxCode,
        String contactEmail,
        String contactPhone
) {}

