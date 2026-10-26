package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.command.ResubmitStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.command.ReviewStoreCategoryMappingCommand;
import com.nexus.catalog.application.dto.response.StoreCategoryMappingResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.catalog.domain.model.MappingReviewDecision;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.dto.ReviewStoreCategoryMappingRequest;
import com.nexus.catalog.interfaces.rest.dto.ResubmitStoreCategoryMappingRequest;
import com.nexus.catalog.interfaces.rest.dto.StoreCategoryMappingReviewResponse;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/category-mappings")
@RequiredArgsConstructor
@Tag(name = "Category mapping", description = "Internal STORE-to-GLOBAL mapping review APIs")
public class CategoryMappingReviewController {

    private final CategoryManagementService categoryManagementService;
    private final CategoryManagementActorResolver actorResolver;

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
