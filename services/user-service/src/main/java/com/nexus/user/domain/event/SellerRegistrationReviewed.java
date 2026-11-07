package com.nexus.user.domain.event;

import java.time.Instant;
import java.util.UUID;

public record SellerRegistrationReviewed(
        String eventId,
        String eventType,
        Instant occurredAt,
        String traceId,
        UUID registrationId,
        UUID userId,
        UUID storeId,
        String storeName,
        boolean approved,
        String rejectionReason,
        UUID reviewedBy
) {}

