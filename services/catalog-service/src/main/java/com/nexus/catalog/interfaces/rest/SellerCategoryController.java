package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.command.CreateStoreCategoryCommand;
import com.nexus.catalog.application.dto.response.ManagedCategoryResponse;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.dto.SellerCategoryPageResponse;
import com.nexus.catalog.interfaces.rest.dto.SellerCategoryResponse;
import com.nexus.catalog.interfaces.rest.dto.SellerCreateCategoryRequest;
import com.nexus.catalog.interfaces.rest.dto.SellerCreateCategoryResponse;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/seller/categories")
@RequiredArgsConstructor
@Tag(name = "Seller Categories", description = "Seller Store Category Management APIs")
public class SellerCategoryController {

    private final CategoryManagementService categoryManagementService;
    private final CategoryManagementActorResolver actorResolver;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Seller creates a STORE Category and initiates mapping review")
    public ApiResponse<SellerCreateCategoryResponse> createCategory(
            @Valid @RequestBody SellerCreateCategoryRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireSeller(actor);

        ManagedCategoryResponse response = categoryManagementService.createStoreCategory(
                actor,
                new CreateStoreCategoryCommand(
                        request.name(),
                        request.parentId(),
                        request.globalCategoryId(),
                        null,
                        request.requestReason(),
                        request.description()
                )
        );

        SellerCreateCategoryResponse body = new SellerCreateCategoryResponse(
                response.id(),
                response.mapping() != null ? response.mapping().currentRequestId() : null,
                response.mapping() != null ? response.mapping().globalCategoryId() : request.globalCategoryId(),
                response.name(),
                response.mapping() != null ? response.mapping().status() : null
        );

        return ApiResponse.ok(body, traceId());
    }

    @GetMapping
    @Operation(summary = "Seller lists their own STORE Categories with mapping status and product count")
    public ApiResponse<SellerCategoryPageResponse> listCategories(
            @Parameter(description = "Page number (1-based)", example = "1")
            @RequestParam(defaultValue = "1") Integer page,
            @Parameter(description = "Items per page (1 to 100)", example = "20")
            @RequestParam(defaultValue = "20") Integer limit,
            @Parameter(description = "Filter by Mapping Status (ALL, PENDING, APPROVED, REJECTED)", example = "ALL")
            @RequestParam(defaultValue = "ALL") String status,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireSeller(actor);

        int validatedPage = (page == null || page < 1) ? 1 : page;
        int validatedLimit = (limit == null || limit < 1) ? 20 : Math.min(limit, 100);
        Pageable pageable = PageRequest.of(validatedPage - 1, validatedLimit);

        Page<SellerCategoryResponse> result = categoryManagementService.getSellerCategories(actor, status, pageable);

        PaginationResponse pagination = new PaginationResponse(
                validatedPage,
                validatedLimit,
                result.getTotalElements(),
                result.getTotalPages()
        );

        return ApiResponse.ok(new SellerCategoryPageResponse(result.getContent(), pagination), traceId());
    }

    @org.springframework.web.bind.annotation.PatchMapping("/{id}")
    @Operation(summary = "Seller updates STORE Category name or resubmits rejected mapping")
    public ApiResponse<SellerCategoryResponse> updateCategory(
            @org.springframework.web.bind.annotation.PathVariable java.util.UUID id,
            @Valid @RequestBody com.nexus.catalog.interfaces.rest.dto.SellerUpdateCategoryRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireSeller(actor);

        SellerCategoryResponse response = categoryManagementService.updateSellerCategory(
                actor,
                id,
                request.name(),
                request.globalCategoryId(),
                request.description(),
                request.requestReason()
        );

        return ApiResponse.ok(response, traceId());
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/{id}")
    @Operation(summary = "Seller soft deletes STORE Category preserving historical mappings")
    public ApiResponse<Void> deleteCategory(
            @org.springframework.web.bind.annotation.PathVariable java.util.UUID id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireSeller(actor);

        categoryManagementService.deleteSellerCategory(actor, id);

        return ApiResponse.ok(null, traceId());
    }

    private void requireSeller(CategoryManagementActor actor) {
        if (actor.role() != CatalogActorRole.SELLER) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "Only SELLER can access seller category endpoints");
        }
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
