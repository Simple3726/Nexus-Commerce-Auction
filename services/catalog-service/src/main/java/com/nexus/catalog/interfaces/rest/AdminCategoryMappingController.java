package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingPageResponse;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingResponse;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.nexus.catalog.interfaces.rest.dto.AdminApproveCategoryMappingRequest;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingReviewResponse;
import com.nexus.catalog.interfaces.rest.dto.AdminRejectCategoryMappingRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@RestController
@RequestMapping("/api/v1/admin/category-mappings")
@RequiredArgsConstructor
@Tag(name = "Admin Category Mapping", description = "Administrator Category Mapping Management APIs (F33, F34, F35, F36)")
public class AdminCategoryMappingController {

    private final CategoryManagementService categoryManagementService;
    private final CategoryManagementActorResolver actorResolver;

    @GetMapping
    @Operation(summary = "Admin lists category mapping requests with filtering and pagination (F33)")
    public ApiResponse<AdminCategoryMappingPageResponse> listCategoryMappings(
            @Parameter(description = "Page number (1-based)", example = "1")
            @RequestParam(defaultValue = "1") Integer page,
            @Parameter(description = "Items per page (1 to 100)", example = "20")
            @RequestParam(defaultValue = "20") Integer limit,
            @Parameter(description = "Filter by status (PENDING, APPROVED, REJECTED, ALL)", example = "ALL")
            @RequestParam(defaultValue = "ALL") String status,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireAdmin(actor);

        int requestedPage = page == null ? 1 : page;
        int requestedLimit = limit == null ? 20 : limit;
        if (requestedPage < 1) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "page must be greater than or equal to 1");
        }
        if (requestedLimit < 1 || requestedLimit > 100) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "limit must be between 1 and 100");
        }

        Pageable pageable = PageRequest.of(requestedPage - 1, requestedLimit);
        Page<AdminCategoryMappingResponse> result = categoryManagementService.getAdminCategoryMappings(actor, status, pageable);

        PaginationResponse pagination = new PaginationResponse(
                requestedPage,
                requestedLimit,
                result.getTotalElements(),
                result.getTotalPages()
        );

        return ApiResponse.ok(new AdminCategoryMappingPageResponse(result.getContent(), pagination), traceId());
    }

    @GetMapping("/{mappingRequestId}")
    @Operation(summary = "Admin views category mapping request detail (F34)")
    public ApiResponse<AdminCategoryMappingResponse> getCategoryMappingDetail(
            @Parameter(description = "Mapping Request ID", example = "33333333-3333-4333-8333-333333333333")
            @PathVariable UUID mappingRequestId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireAdmin(actor);

        AdminCategoryMappingResponse response = categoryManagementService.getAdminCategoryMappingDetail(actor, mappingRequestId);
        return ApiResponse.ok(response, traceId());
    }

    @PostMapping("/{mappingRequestId}/approve")
    @Operation(summary = "Admin approves category mapping request (F35)")
    public ApiResponse<AdminCategoryMappingReviewResponse> approveCategoryMapping(
            @Parameter(description = "Mapping Request ID", example = "8a000001-926d-1bf9-8192-6da5e82b0101")
            @PathVariable UUID mappingRequestId,
            @RequestBody(required = false) AdminApproveCategoryMappingRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireAdmin(actor);

        String reason = request != null ? request.reason() : null;
        AdminCategoryMappingReviewResponse response = categoryManagementService.approveAdminCategoryMapping(
                actor, mappingRequestId, reason);
        return ApiResponse.ok(response, traceId());
    }

    @PostMapping("/{mappingRequestId}/reject")
    @Operation(summary = "Admin rejects category mapping request (F36)")
    public ApiResponse<AdminCategoryMappingReviewResponse> rejectCategoryMapping(
            @Parameter(description = "Mapping Request ID", example = "8a000002-926d-1bf9-8192-6da5e82b0102")
            @PathVariable UUID mappingRequestId,
            @Valid @RequestBody(required = false) AdminRejectCategoryMappingRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        requireAdmin(actor);

        if (request == null || request.reason() == null || request.reason().isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "Review reason is required for rejection");
        }

        AdminCategoryMappingReviewResponse response = categoryManagementService.rejectAdminCategoryMapping(
                actor, mappingRequestId, request.reason());
        return ApiResponse.ok(response, traceId());
    }

    private void requireAdmin(CategoryManagementActor actor) {
        if (actor == null || actor.role() != CatalogActorRole.ADMIN) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "Only ADMIN can access admin category mapping endpoints");
        }
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
