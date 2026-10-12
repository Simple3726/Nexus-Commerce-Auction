package com.nexus.catalog.application.dto.response;

import java.util.List;

public record ProductListData(
    List<ProductCardResponse> items,
    PaginationResponse pagination
) {}
