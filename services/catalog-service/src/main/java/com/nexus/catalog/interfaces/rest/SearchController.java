package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse;
import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.AutocompleteResponse;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.service.AiShoppingAssistantService;
import com.nexus.catalog.application.service.SearchService;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/search")
@Tag(name = "Search", description = "Unified Search & AI Shopping Assistant APIs")
public class SearchController {

    private final SearchService searchService;

    @Autowired(required = false)
    private AiShoppingAssistantService aiShoppingAssistantService;

    public SearchController(SearchService searchService) {
        this(searchService, null);
    }

    @Autowired
    public SearchController(SearchService searchService,
                            @Autowired(required = false) AiShoppingAssistantService aiShoppingAssistantService) {
        this.searchService = searchService;
        this.aiShoppingAssistantService = aiShoppingAssistantService;
    }

    @GetMapping
    @Operation(
            summary = "Unified search products",
            description = "Public endpoint to search across buy-now and auction products with facet filters, sorting, and pagination"
    )
    public ProductListEnvelope searchProducts(@Valid @ParameterObject SearchProductQuery query) {
        return searchService.searchProducts(query);
    }

    @GetMapping("/autocomplete")
    @Operation(
            summary = "Fast autocomplete suggestions",
            description = "Lightweight endpoint returning top 5 keywords and 3-5 featured products"
    )
    public ApiResponse<AutocompleteResponse> autocomplete(
            @Parameter(description = "User query prefix", example = "sei")
            @RequestParam(required = false, defaultValue = "") String q
    ) {
        return ApiResponse.ok(searchService.autocomplete(q), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/similar")
    @Operation(
            summary = "Find similar products (alternative products)",
            description = "Products in same sub-category within +-30% price range, excluding current product"
    )
    public ApiResponse<List<ProductCardResponse>> getSimilarProducts(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "6") int limit
    ) {
        return ApiResponse.ok(searchService.getSimilarProducts(id, limit), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/compatible")
    @Operation(
            summary = "Find compatible products (cross-sell bundle)",
            description = "Cross-sell accessories and complementary products outside main category"
    )
    public ApiResponse<List<ProductCardResponse>> getCompatibleProducts(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "6") int limit
    ) {
        return ApiResponse.ok(searchService.getCompatibleProducts(id, limit), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/ai/assistant")
    @Operation(
            summary = "Conversational AI Shopping Assistant & AI Search",
            description = "Clarifies user shopping requirements (use case, budget) and returns validated search suggestions, authoritative products, and related items."
    )
    public ApiResponse<AiShoppingAssistantResponse> chatWithAiAssistant(
            @Valid @RequestBody AiShoppingAssistantRequest request,
            HttpServletRequest servletRequest
    ) {
        String clientIp = servletRequest != null ? servletRequest.getRemoteAddr() : "anonymous";
        return ApiResponse.ok(
                aiShoppingAssistantService.chat(request, clientIp),
                MDC.get(TraceIdFilter.MDC_KEY)
        );
    }
}
