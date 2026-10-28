package com.nexus.catalog.application.dto.response;

/** One uploaded image, as returned by {@code POST /api/v1/media/images}. */
public record MediaFileResponse(
        String mediaId,
        String fileName,
        String url,
        String contentType,
        long size
) {
}

