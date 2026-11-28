package com.nexus.catalog.application.dto.response;

import java.time.Instant;
import java.util.UUID;

/**
 * Response payload for {@code POST /api/v1/job-applications/cv/upload} (API 13).
 * Never exposes internal S3/MinIO bucket names or object keys.
 */
public record CvUploadResponse(
        UUID cvFileId,
        String fileName,
        String contentType,
        long size,
        String sha256Checksum,
        Instant uploadedAt
) {
}
