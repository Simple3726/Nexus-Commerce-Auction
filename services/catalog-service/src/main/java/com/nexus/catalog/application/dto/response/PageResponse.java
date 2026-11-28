package com.nexus.catalog.application.dto.response;

import java.util.List;
import org.springframework.data.domain.Page;

/**
 * Standard paginated list wrapper for BE2-04 endpoints matching Plan V3 {@code PageResponse<T>}.
 */
public record PageResponse<T>(
        List<T> items,
        int page,
        int limit,
        long totalElements,
        int totalPages
) {

    public static <T> PageResponse<T> from(Page<T> springPage) {
        return new PageResponse<>(
                springPage.getContent(),
                springPage.getNumber(),
                springPage.getSize(),
                springPage.getTotalElements(),
                springPage.getTotalPages()
        );
    }
}
