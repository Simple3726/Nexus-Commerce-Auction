package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.service.SearchService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/search")
@RequiredArgsConstructor
@Tag(name = "Search", description = "Unified Search APIs")
public class SearchController {

    private final SearchService searchService;

    @GetMapping
    @Operation(
            summary = "Unified search products",
            description = "Public endpoint to search across buy-now and auction products with facet filters, sorting, and pagination"
    )
    public ProductListEnvelope searchProducts(@Valid @ParameterObject SearchProductQuery query) {
        return searchService.searchProducts(query);
    }
}
