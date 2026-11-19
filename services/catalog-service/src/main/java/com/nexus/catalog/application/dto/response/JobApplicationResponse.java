package com.nexus.catalog.application.dto.response;

import com.nexus.catalog.domain.model.JobApplicationStatus;
import java.time.Instant;
import java.util.UUID;

/**
 * Response payload for Job Application endpoints (API 01..06).
 * Never leaks raw S3/MinIO object keys or storage credentials.
 */
public record JobApplicationResponse(
        UUID id,
        UUID productId,
        String productName,
        UUID applicantId,
        String fullName,
        String email,
        String phone,
        UUID cvFileId,
        String cvFileName,
        String cvDownloadUrl,
        String coverLetter,
        JobApplicationStatus status,
        Instant createdAt,
        Instant updatedAt
) {
}
