package com.nexus.catalog.interfaces.rest.dto;

import com.nexus.catalog.application.dto.response.PaginationResponse;
import java.util.List;

public record SellerCategoryPageResponse(
        List<SellerCategoryResponse> items,
        PaginationResponse pagination
) {
}
