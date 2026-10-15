package com.nexus.catalog.application.dto.response;

import java.util.List;

/** Public, active Product records listed in one public Category context. */
public record CategoryProductPageResponse(
        List<CategoryProductResponse> items,
        PaginationResponse pagination
) {}
