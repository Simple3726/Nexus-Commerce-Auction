package com.nexus.catalog.application.dto.request;

import com.nexus.catalog.domain.model.JobApplicationStatus;
import jakarta.validation.constraints.NotNull;

/**
 * Request payload for {@code PATCH /api/v1/seller/job-applications/{applicationId}/status} (API 06).
 */
public record UpdateJobApplicationStatusRequest(
        @NotNull(message = "Target status is required")
        JobApplicationStatus status
) {
}
