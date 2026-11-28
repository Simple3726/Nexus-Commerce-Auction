package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import java.time.Instant;
import java.util.UUID;

/**
 * Response payload for Private Concierge endpoints (API 07..12).
 */
public record ConciergeRequestResponse(
        UUID id,
        String inquiryCode,
        UUID productId,
        String productName,
        UUID requesterId,
        String contactName,
        String contactPhone,
        String contactEmail,
        String preferredContactMethod,
        String consultationTopic,
        String budgetRange,
        String appointmentWindow,
        boolean ndaAccepted,
        String message,
        ConciergeRequestStatus status,
        Instant createdAt,
        Instant updatedAt
) {
}
