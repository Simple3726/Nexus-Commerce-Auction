package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.CategoryProductFilter;
import com.nexus.catalog.application.dto.request.CategoryProductSort;
import com.nexus.catalog.application.dto.command.CreateGlobalCategoryCommand;
import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.response.CategoryDetailResponse;
import com.nexus.catalog.application.dto.response.CategoryNavigationPageResponse;
import com.nexus.catalog.application.dto.response.CategoryProductPageResponse;
import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.application.service.CategoryNavigationService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.dto.CreateCategoryRequest;
import com.nexus.catalog.interfaces.rest.dto.ManagedCategoryRestResponse;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/categories")
@RequiredArgsConstructor
@Tag(name = "Category", description = "Public category navigation APIs")
public class CategoryController {

    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 100;

    private final CategoryNavigationService categoryNavigationService;
    private final CategoryManagementService categoryManagementService;
    private final CategoryManagementActorResolver actorResolver;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a GLOBAL or STORE Category")
    public ApiResponse<ManagedCategoryRestResponse> createCategory(
            @Valid @RequestBody CreateCategoryRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        CategoryScope scope = managementScope(request.scope());
        ManagedCategoryResponse response = switch (scope) {
            case GLOBAL -> createGlobalCategory(actor, request);
            case STORE -> createStoreCategory(actor, request);
        };
        return ApiResponse.ok(toManagementResponse(response), traceId());
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a Category (SELLER deletes own STORE Category; ADMIN deletes GLOBAL Category)")
    public ApiResponse<Void> deleteCategory(
            @PathVariable UUID id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        if (actor == null || actor.role() == null) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_CATEGORY_ACCESS);
        }
        switch (actor.role()) {
            case SELLER -> categoryManagementService.deleteSellerCategory(actor, id);
            case ADMIN -> categoryManagementService.deleteCategory(actor, id);
            default -> throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "You do not have permission to delete this category");
        }
        return ApiResponse.ok(null, traceId());
    }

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

    @GetMapping("/by-slug/{slug}")
    @Operation(summary = "Get one public Category by SEO slug with breadcrumbs in its context")
    public ApiResponse<CategoryDetailResponse> getCategoryBySlug(
            @PathVariable String slug,
            @RequestParam(required = false) String scope,
            @RequestParam(required = false) UUID sellerId
    ) {
        CategoryDetailResponse response = categoryNavigationService.getPublicCategoryDetailBySlug(
                resolveContext(scope, sellerId), sellerId, slug);
        return ApiResponse.ok(response, traceId());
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
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) String condition,
            @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "1") Integer page,
            @RequestParam(defaultValue = "20") Integer limit
    ) {
        Page<CategoryProductResponse> result =
                categoryNavigationService.getPublicProductsByCategory(
                        resolveContext(scope, sellerId), sellerId, id,
                        productFilter(minPrice, maxPrice, condition, sort), pageRequest(page, limit));
        return ApiResponse.ok(new CategoryProductPageResponse(
                result.getContent(), pagination(result, page, limit)), traceId());
    }

    private CategoryScope resolveContext(String scope, UUID sellerId) {
        if ((scope == null || scope.isBlank()) && sellerId == null) {
            return CategoryScope.GLOBAL;
        }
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

    private ManagedCategoryResponse createGlobalCategory(
            CategoryManagementActor actor,
            CreateCategoryRequest request
    ) {
        if (actor.role() != CatalogActorRole.ADMIN) {
            return categoryManagementService.createGlobalCategory(actor,
                    new CreateGlobalCategoryCommand(request.name(), request.parentId()));
        }
        if (request.globalCategoryId() != null || request.targetSellerId() != null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "GLOBAL Category must not include globalCategoryId or targetSellerId");
        }
        return categoryManagementService.createGlobalCategory(actor,
                new CreateGlobalCategoryCommand(request.name(), request.parentId()));
    }

    private ManagedCategoryResponse createStoreCategory(
            CategoryManagementActor actor,
            CreateCategoryRequest request
    ) {
        if (actor.role() == CatalogActorRole.SELLER && request.targetSellerId() != null) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "SELLER must not provide targetSellerId");
        }
        if (actor.role() == CatalogActorRole.ADMIN && request.targetSellerId() == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "targetSellerId is required when ADMIN creates a STORE Category");
        }
        if (request.globalCategoryId() == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "globalCategoryId is required when scope is STORE");
        }
        return categoryManagementService.createStoreCategory(actor,
                new CreateStoreCategoryCommand(
                        request.name(), request.parentId(), request.globalCategoryId(), request.targetSellerId()));
    }

    private CategoryScope managementScope(String scope) {
        CategoryScope categoryScope = CategoryScope.fromRequest(scope);
        if (categoryScope == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "scope must be GLOBAL or STORE");
        }
        return categoryScope;
    }

    private ManagedCategoryRestResponse toManagementResponse(ManagedCategoryResponse response) {
        ManagedCategoryRestResponse.CategoryMappingStatusResponse mapping = response.mapping() == null ? null
                : new ManagedCategoryRestResponse.CategoryMappingStatusResponse(
                        response.mapping().storeCategoryId(),
                        response.mapping().globalCategoryId(),
                        response.mapping().status());
        return new ManagedCategoryRestResponse(
                response.id(), response.name(), response.parentId(), response.level(), response.scope(),
                response.sellerId(), response.status(), mapping);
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

    private CategoryProductFilter productFilter(
            BigDecimal minPrice,
            BigDecimal maxPrice,
            String condition,
            String sort
    ) {
        if (minPrice != null && minPrice.signum() < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice must not be negative");
        }
        if (maxPrice != null && maxPrice.signum() < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "maxPrice must not be negative");
        }
        if (minPrice != null && maxPrice != null && minPrice.compareTo(maxPrice) > 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice must be less than or equal to maxPrice");
        }
        return new CategoryProductFilter(minPrice, maxPrice, resolveCondition(condition), resolveProductSort(sort));
    }

    private ProductCondition resolveCondition(String condition) {
        if (condition == null) {
            return null;
        }
        try {
            ProductCondition parsed = ProductCondition.valueOf(condition.toUpperCase(Locale.ROOT));
            if (parsed == ProductCondition.NEW || parsed == ProductCondition.USED) {
                return parsed;
            }
        } catch (IllegalArgumentException ignored) {
            // Converts all unsupported values to the API's normal bad request response below.
        }
        throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "condition must be NEW or USED");
    }

    private CategoryProductSort resolveProductSort(String sort) {
        if (sort == null || sort.isBlank() || "newest".equalsIgnoreCase(sort)) {
            return CategoryProductSort.NEWEST;
        }
        if ("price_asc".equalsIgnoreCase(sort)) {
            return CategoryProductSort.PRICE_ASC;
        }
        if ("price_desc".equalsIgnoreCase(sort)) {
            return CategoryProductSort.PRICE_DESC;
        }
        throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                "sort must be newest, price_asc, or price_desc");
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
