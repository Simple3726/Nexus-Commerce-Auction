package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.UpdateConciergeRequestStatusDto;
import com.nexus.catalog.application.dto.response.ConciergeRequestResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.service.PrivateConciergeService;
import com.nexus.catalog.domain.model.ConciergeRequestStatus;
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
@Tag(name = "Seller Private Concierge Requests", description = "Seller/Admin management endpoints for concierge requests (BE2-04)")
public class SellerPrivateConciergeController {

    private final PrivateConciergeService conciergeService;
    private final CatalogActorResolver actorResolver;

    @GetMapping("/api/v1/seller/products/{productId}/concierge-requests")
    @Operation(summary = "API 11 – List concierge requests submitted to an owned listing")
    public ApiResponse<PageResponse<ConciergeRequestResponse>> listSellerProductRequests(
            @PathVariable UUID productId,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolveSellerOrAdmin(authentication);
        ConciergeRequestStatus parsedStatus = PrivateConciergeController.parseOptionalStatus(status);
        PageResponse<ConciergeRequestResponse> data = conciergeService.listSellerProductRequests(
                productId, actor.userId(), actor.role(), parsedStatus, page, limit);
        return ApiResponse.ok(data, traceId());
    }

    @PatchMapping("/api/v1/seller/concierge-requests/{requestId}/status")
    @Operation(summary = "API 12 – Update concierge request status (Seller Owner or Admin)")
    public ApiResponse<ConciergeRequestResponse> updateRequestStatus(
            @PathVariable UUID requestId,
            @Valid @RequestBody UpdateConciergeRequestStatusDto request,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolveSellerOrAdmin(authentication);
        ConciergeRequestResponse data = conciergeService.updateRequestStatus(
                requestId, actor.userId(), actor.role(), request);
        return ApiResponse.ok("Private concierge request status updated successfully", data, traceId());
    }

    private static String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
