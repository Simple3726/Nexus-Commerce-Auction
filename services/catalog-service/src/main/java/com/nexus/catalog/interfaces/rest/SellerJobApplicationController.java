package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.UpdateJobApplicationStatusRequest;
import com.nexus.catalog.application.dto.response.JobApplicationResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.service.JobApplicationService;
import com.nexus.catalog.domain.model.JobApplicationStatus;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver.AuthenticatedCatalogActor;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
@RequiredArgsConstructor
@Tag(name = "Seller Job Applications", description = "Seller/Admin management endpoints for job applications (BE2-04)")
public class SellerJobApplicationController {

    private final JobApplicationService jobApplicationService;
    private final CatalogActorResolver actorResolver;

    @GetMapping("/api/v1/seller/products/{productId}/job-applications")
    @Operation(summary = "API 05 – List job applications submitted to an owned JOBS listing")
    public ApiResponse<PageResponse<JobApplicationResponse>> listSellerProductApplications(
            @PathVariable UUID productId,
            @RequestParam(required = false) JobApplicationStatus status,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolveSellerOrAdmin(authentication);
        PageResponse<JobApplicationResponse> data = jobApplicationService.listSellerProductApplications(
                productId, actor.userId(), actor.role(), status, page, limit);
        return ApiResponse.ok(data, traceId());
    }

    @PatchMapping("/api/v1/seller/job-applications/{applicationId}/status")
    @Operation(summary = "API 06 – Update job application status (Seller Owner or Admin)")
    public ApiResponse<JobApplicationResponse> updateApplicationStatus(
            @PathVariable UUID applicationId,
            @Valid @RequestBody UpdateJobApplicationStatusRequest request,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolveSellerOrAdmin(authentication);
        JobApplicationResponse data = jobApplicationService.updateApplicationStatus(
                applicationId, actor.userId(), actor.role(), request);
        return ApiResponse.ok("Job application status updated successfully", data, traceId());
    }

    private static String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
