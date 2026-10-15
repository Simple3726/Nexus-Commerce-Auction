package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.CategoryDetailResponse;
import com.nexus.catalog.application.dto.response.CategoryNavigationPageResponse;
import com.nexus.catalog.application.dto.response.CategoryProductPageResponse;
import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.service.CategoryNavigationService;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/categories")
@RequiredArgsConstructor
@Tag(name = "Category", description = "Public category navigation APIs")
public class CategoryController {

    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 100;

    private final CategoryNavigationService categoryNavigationService;

    @GetMapping
    @Operation(summary = "List public categories in one GLOBAL or STORE context")
    public ApiResponse<CategoryNavigationPageResponse> listCategories(
            @RequestParam(required = false) String scope,
            @RequestParam(required = false) UUID sellerId,
            @RequestParam(required = false) UUID parentId,
            @RequestParam(defaultValue = "1") Integer page,
            @RequestParam(defaultValue = "20") Integer limit
    ) {
        CategoryScope categoryScope = resolveContext(scope, sellerId);
        Page<com.nexus.catalog.application.dto.response.CategoryNavigationItemResponse> result =
                categoryNavigationService.getPublicCategories(
                categoryScope, sellerId, parentId, pageRequest(page, limit));
        return ApiResponse.ok(new CategoryNavigationPageResponse(
                result.getContent(), pagination(result, page, limit)), traceId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get one public Category with breadcrumbs in its context")
    public ApiResponse<CategoryDetailResponse> getCategory(
            @PathVariable UUID id,
            @RequestParam(required = false) String scope,
            @RequestParam(required = false) UUID sellerId
    ) {
        CategoryDetailResponse response = categoryNavigationService.getPublicCategoryDetail(
                resolveContext(scope, sellerId), sellerId, id);
        return ApiResponse.ok(response, traceId());
    }

    @GetMapping("/{id}/products")
    @Operation(summary = "List active public Products in a Category and its public descendants")
    public ApiResponse<CategoryProductPageResponse> getCategoryProducts(
            @PathVariable UUID id,
            @RequestParam(required = false) String scope,
            @RequestParam(required = false) UUID sellerId,
            @RequestParam(defaultValue = "1") Integer page,
            @RequestParam(defaultValue = "20") Integer limit
    ) {
        Page<CategoryProductResponse> result =
                categoryNavigationService.getPublicProductsByCategory(
                        resolveContext(scope, sellerId), sellerId, id, pageRequest(page, limit));
        return ApiResponse.ok(new CategoryProductPageResponse(
                result.getContent(), pagination(result, page, limit)), traceId());
    }

    private CategoryScope resolveContext(String scope, UUID sellerId) {
        CategoryScope categoryScope = CategoryScope.fromRequest(scope);
        if (categoryScope == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "scope must be GLOBAL or STORE");
        }
        if (categoryScope == CategoryScope.GLOBAL && sellerId != null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "sellerId is not allowed when scope is GLOBAL");
        }
        if (categoryScope == CategoryScope.STORE && sellerId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "sellerId is required when scope is STORE");
        }
        return categoryScope;
    }

    private Pageable pageRequest(Integer page, Integer limit) {
        int requestedPage = page == null ? 1 : page;
        int requestedLimit = limit == null ? DEFAULT_LIMIT : limit;
        if (requestedPage < 1) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "page must be greater than or equal to 1");
        }
        if (requestedLimit < 1 || requestedLimit > MAX_LIMIT) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "limit must be between 1 and " + MAX_LIMIT);
        }
        return PageRequest.of(requestedPage - 1, requestedLimit);
    }

    private PaginationResponse pagination(Page<?> page, Integer requestedPage, Integer requestedLimit) {
        long total = page.getTotalElements();
        int limit = requestedLimit == null ? DEFAULT_LIMIT : requestedLimit;
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / limit);
        return new PaginationResponse(requestedPage == null ? 1 : requestedPage, limit, total, totalPages);
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
