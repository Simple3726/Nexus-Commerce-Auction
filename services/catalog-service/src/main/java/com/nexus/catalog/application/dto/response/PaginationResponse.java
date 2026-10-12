package com.nexus.catalog.application.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PaginationResponse(
    int page,
    int limit,
    long total,
    @JsonProperty("total_pages") int totalPages
) {}
