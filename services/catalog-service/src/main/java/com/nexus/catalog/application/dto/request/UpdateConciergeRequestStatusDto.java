package com.nexus.catalog.application.dto.request;

import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import jakarta.validation.constraints.NotBlank;

/**
 * Request payload for {@code PATCH /api/v1/seller/concierge-requests/{requestId}/status} (API 12).
 * Accepts canonical statuses or legacy alias {@code SCHEDULED}, normalizing strictly to
 * {@link ConciergeRequestStatus#CONSULTATION_SCHEDULED}.
 */
public record UpdateConciergeRequestStatusDto(
        @NotBlank(message = "Target status is required")
        String status
) {

    public UpdateConciergeRequestStatusDto(ConciergeRequestStatus canonicalStatus) {
        this(canonicalStatus != null ? canonicalStatus.name() : null);
    }

    public ConciergeRequestStatus toCanonicalStatus() {
        try {
            return ConciergeRequestStatus.fromInput(status);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
    }
}
