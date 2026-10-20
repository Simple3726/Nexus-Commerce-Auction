package com.nexus.catalog.application.dto.response;

import java.util.List;

public record CategoryNavigationPageResponse(
        List<CategoryNavigationItemResponse> items,
        PaginationResponse pagination
) {}
