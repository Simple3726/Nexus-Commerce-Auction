package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse;
import com.nexus.catalog.application.dto.ai.AiUserStateDto;
import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.AutocompleteResponse;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.service.AiShoppingAssistantService;
import com.nexus.catalog.application.service.SearchService;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductDomainType;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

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
    public ProductListEnvelope searchProducts(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) ProductCondition condition,
            @RequestParam(required = false) Boolean isAuction,
            @RequestParam(required = false) String brand,
            @RequestParam(required = false) UUID sellerId,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer limit,
            @RequestParam(required = false) ProductDomainType domainType
    ) {
        if (page != null && page < 1) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Page must be greater than or equal to 1");
        }
        if (limit != null && (limit < 1 || limit > 100)) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Limit must be between 1 and 100");
        }
        if (minPrice != null && minPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice must be non-negative");
        }
        if (maxPrice != null && maxPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "maxPrice must be non-negative");
        }
        if (q != null && q.trim().length() > 200) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "q must not exceed 200 characters");
        }
        if (brand != null && brand.trim().length() > 100) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "brand must not exceed 100 characters");
        }
        SearchProductQuery query = new SearchProductQuery(
                q,
                categoryId,
                minPrice,
                maxPrice,
                condition,
                isAuction,
                brand,
                sellerId,
                sort,
                page,
                limit,
                domainType
        );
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
            description = "Clarifies user shopping requirements (use case, budget) and returns validated search suggestions, detailed model recommendations, and related items."
    )
    public ApiResponse<AiShoppingAssistantResponse> chatWithAiAssistant(
            @Valid @RequestBody AiShoppingAssistantRequest request,
            HttpServletRequest servletRequest,
            Authentication auth
    ) {
        UUID userId = extractOptionalUserId(auth);
        String clientKey = userId != null
                ? userId.toString()
                : (servletRequest != null ? servletRequest.getRemoteAddr() : "anonymous");

        AiShoppingAssistantResponse response = aiShoppingAssistantService.chat(request, clientKey);

        // Automatically persist interest profile & policy consent into PostgreSQL when user is logged in
        if (userId != null && response != null) {
            AiShoppingAssistantRequest.RequirementStateDto state = response.requirementState();
            aiShoppingAssistantService.syncUserState(
                    userId,
                    new AiUserStateDto.SyncAiUserStateRequest(
                            request.policyAccepted(),
                            "v1.0",
                            state != null && state.keywords() != null ? state.keywords() : request.message(),
                            state != null ? state.productType() : null,
                            state != null ? state.brand() : null,
                            state != null ? state.maxPrice() : null,
                            4,
                            null
                    )
            );
        }

        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/ai/state")
    @Operation(
            summary = "Get persisted AI chat history sessions, policy consent, and user interest profile from PostgreSQL"
    )
    public ApiResponse<AiUserStateDto> getAiUserState(Authentication auth) {
        UUID userId = extractOptionalUserId(auth);
        if (userId == null || aiShoppingAssistantService == null) {
            return ApiResponse.ok(
                    new AiUserStateDto(false, null, null, null, List.of()),
                    MDC.get(TraceIdFilter.MDC_KEY)
            );
        }
        return ApiResponse.ok(aiShoppingAssistantService.getUserState(userId), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/ai/state")
    @Operation(
            summary = "Save or update AI chat session, policy consent, and user interest signal in PostgreSQL"
    )
    public ApiResponse<AiUserStateDto> syncAiUserState(
            @RequestBody AiUserStateDto.SyncAiUserStateRequest request,
            Authentication auth
    ) {
        UUID userId = extractOptionalUserId(auth);
        if (userId == null || aiShoppingAssistantService == null) {
            return ApiResponse.ok(
                    new AiUserStateDto(false, null, null, null, List.of()),
                    MDC.get(TraceIdFilter.MDC_KEY)
            );
        }
        return ApiResponse.ok(
                aiShoppingAssistantService.syncUserState(userId, request),
                MDC.get(TraceIdFilter.MDC_KEY)
        );
    }

    @DeleteMapping("/ai/sessions/{sessionId}")
    @Operation(
            summary = "Delete a saved AI chat session from PostgreSQL"
    )
    public ApiResponse<Void> deleteAiSession(
            @PathVariable String sessionId,
            Authentication auth
    ) {
        UUID userId = extractOptionalUserId(auth);
        if (userId != null && aiShoppingAssistantService != null && sessionId != null) {
            UUID parsedSessionId = toDeterministicUuid(sessionId);
            aiShoppingAssistantService.deleteUserSession(userId, parsedSessionId);
        }
        return ApiResponse.ok(null, MDC.get(TraceIdFilter.MDC_KEY));
    }

    private static UUID extractOptionalUserId(Authentication auth) {
        if (auth instanceof JwtAuthenticationToken jwtAuth && auth.isAuthenticated()) {
            try {
                return UUID.fromString(jwtAuth.getToken().getSubject());
            } catch (Exception ignored) {
            }
        }
        return null;
    }

    public static UUID toDeterministicUuid(String rawId) {
        if (rawId == null || rawId.isBlank()) {
            return UUID.randomUUID();
        }
        try {
            return UUID.fromString(rawId.trim());
        } catch (IllegalArgumentException ex) {
            return UUID.nameUUIDFromBytes(rawId.trim().getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }
    }
}
