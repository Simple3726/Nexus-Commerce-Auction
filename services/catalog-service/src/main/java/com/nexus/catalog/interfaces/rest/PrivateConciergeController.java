package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.request.SubmitConciergeRequestDto;
import com.nexus.catalog.application.dto.response.ConciergeRequestResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.application.service.PrivateConciergeService;
import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver;
import com.nexus.catalog.interfaces.rest.support.CatalogActorResolver.AuthenticatedCatalogActor;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
@RequiredArgsConstructor
@Tag(name = "Private Concierge Requests", description = "Buyer/Requester private concierge inquiry endpoints (BE2-04)")
public class PrivateConciergeController {

    private final PrivateConciergeService conciergeService;
    private final CatalogActorResolver actorResolver;

    @PostMapping("/api/v1/products/{productId}/concierge-requests")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "API 07 – Submit a private concierge inquiry for REAL_ESTATE or PRIVATE_SALES listing")
    public ApiResponse<ConciergeRequestResponse> submitRequest(
            @PathVariable UUID productId,
            @Valid @RequestBody SubmitConciergeRequestDto request,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        ConciergeRequestResponse data =
                conciergeService.submitRequest(productId, actor.userId(), request);
        return ApiResponse.ok("Private concierge request submitted successfully", data, traceId());
    }

    @GetMapping("/api/v1/concierge-requests/me")
    @Operation(summary = "API 08 – List my submitted private concierge requests")
    public ApiResponse<PageResponse<ConciergeRequestResponse>> listMyRequests(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID productId,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        ConciergeRequestStatus parsedStatus = parseOptionalStatus(status);
        PageResponse<ConciergeRequestResponse> data =
                conciergeService.listMyRequests(actor.userId(), parsedStatus, productId, page, limit);
        return ApiResponse.ok(data, traceId());
    }

    @GetMapping("/api/v1/concierge-requests/{requestId}")
    @Operation(summary = "API 09 – Get concierge request detail (Requester, Product Seller Owner, or Admin)")
    public ApiResponse<ConciergeRequestResponse> getRequestDetail(
            @PathVariable UUID requestId,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        ConciergeRequestResponse data =
                conciergeService.getRequestDetail(requestId, actor.userId(), actor.role());
        return ApiResponse.ok(data, traceId());
    }

    @PatchMapping("/api/v1/concierge-requests/{requestId}/cancel")
    @Operation(summary = "API 10 – Cancel an open concierge request")
    public ApiResponse<ConciergeRequestResponse> cancelRequest(
            @PathVariable UUID requestId,
            Authentication authentication
    ) {
        AuthenticatedCatalogActor actor = actorResolver.resolve(authentication);
        ConciergeRequestResponse data =
                conciergeService.cancelRequest(requestId, actor.userId());
        return ApiResponse.ok("Private concierge request cancelled successfully", data, traceId());
    }

    static ConciergeRequestStatus parseOptionalStatus(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return ConciergeRequestStatus.fromInput(raw);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST);
        }
    }

    private static String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
