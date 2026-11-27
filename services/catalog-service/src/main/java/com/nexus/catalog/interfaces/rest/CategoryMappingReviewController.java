package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.command.ResubmitStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingPageResponse;
import com.nexus.catalog.interfaces.rest.dto.AdminCategoryMappingResponse;
import com.nexus.catalog.interfaces.rest.dto.ResubmitStoreCategoryMappingRequest;
import com.nexus.catalog.interfaces.rest.dto.ReviewStoreCategoryMappingRequest;
import com.nexus.catalog.interfaces.rest.dto.StoreCategoryMappingReviewResponse;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/category-mappings")
@RequiredArgsConstructor
@Tag(name = "Category mapping", description = "Internal STORE-to-GLOBAL mapping review APIs")
public class CategoryMappingReviewController {

    private final CategoryManagementService categoryManagementService;
    private final CategoryManagementActorResolver actorResolver;

    @GetMapping("/review-queue")
    @Operation(
            summary = "Get category mapping review queue",
            description = "Admin-only read-only endpoint returning STORE-to-GLOBAL category mapping requests queued for review"
    )
    public ApiResponse<AdminCategoryMappingPageResponse> getReviewQueue(
            @Parameter(description = "Page number (1-based)", example = "1")
            @RequestParam(defaultValue = "1") Integer page,
            @Parameter(description = "Items per page (1 to 100)", example = "20")
            @RequestParam(defaultValue = "20") Integer limit,
            @Parameter(description = "Filter by status (PENDING, APPROVED, REJECTED, ALL)", example = "PENDING")
            @RequestParam(defaultValue = "PENDING") String status,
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

    @PostMapping("/{storeCategoryId}/reviews")
    @Operation(summary = "Approve or reject a pending STORE Category mapping")
    public ApiResponse<StoreCategoryMappingReviewResponse> reviewMapping(
            @PathVariable UUID storeCategoryId,
            @Valid @RequestBody ReviewStoreCategoryMappingRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        StoreCategoryMappingResponse response = categoryManagementService.reviewStoreCategoryMapping(
                actor,
                new ReviewStoreCategoryMappingCommand(storeCategoryId, decision(request.decision()), request.reason()));
        return ApiResponse.ok(toResponse(response), traceId());
    }

    @PatchMapping("/{storeCategoryId}")
    @Operation(summary = "Resubmit a rejected STORE Category mapping")
    public ApiResponse<StoreCategoryMappingReviewResponse> resubmitMapping(
            @PathVariable UUID storeCategoryId,
            @Valid @RequestBody ResubmitStoreCategoryMappingRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        CategoryManagementActor actor = actorResolver.resolve(jwt);
        StoreCategoryMappingResponse response = categoryManagementService.resubmitStoreCategoryMapping(
                actor,
                new ResubmitStoreCategoryMappingCommand(storeCategoryId, request.globalCategoryId(), request.reason()));
        return ApiResponse.ok(toResponse(response), traceId());
    }

    private void requireAdmin(CategoryManagementActor actor) {
        if (actor == null || actor.role() != CatalogActorRole.ADMIN) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_CATEGORY_ACCESS,
                    "Only ADMIN can access category mapping review queue");
        }
    }

    private MappingReviewDecision decision(String value) {
        try {
            return MappingReviewDecision.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "decision must be APPROVE or REJECT");
        }
    }

    private StoreCategoryMappingReviewResponse toResponse(StoreCategoryMappingResponse response) {
        return new StoreCategoryMappingReviewResponse(
                response.storeCategoryId(),
                response.globalCategoryId(),
                response.status(),
                response.currentRequestId(),
                response.reviewedAt(),
                response.reviewedBy(),
                response.reviewReason()
        );
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
