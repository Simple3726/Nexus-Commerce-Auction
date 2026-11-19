package com.nexus.catalog.application.dto.response;

import java.io.InputStream;

/**
 * Authorized binary download handle returned by {@code API 14a} and {@code API 14b}.
 */
public record CvDownloadResource(
        InputStream contentStream,
        String fileName,
        String contentType,
        long fileSize
) {
}
