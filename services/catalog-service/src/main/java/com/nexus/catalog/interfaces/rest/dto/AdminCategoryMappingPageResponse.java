package com.nexus.catalog.interfaces.rest.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import java.util.List;

public record AdminCategoryMappingPageResponse(
        @JsonProperty("items") List<AdminCategoryMappingResponse> items,
        @JsonProperty("pagination") PaginationResponse pagination
) {
    @JsonProperty("data")
    public List<AdminCategoryMappingResponse> data() {
        return items;
    }
}
