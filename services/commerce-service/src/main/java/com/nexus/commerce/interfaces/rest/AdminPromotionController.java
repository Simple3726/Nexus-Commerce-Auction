package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.application.service.PromotionService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/promotions")
@RequiredArgsConstructor
@Tag(name = "Admin Promotion Management", description = "Back-office management APIs for platform administrators to manage Global campaigns")
public class AdminPromotionController {

    private final PromotionService promotionService;

    @GetMapping
    @Operation(summary = "Get platform promotions", description = "Query platform promotions with optional scope, status, and keyword filter")
    public ApiResponse<List<PromotionResponse>> getPromotions(
            @RequestParam(required = false) String scope,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            Authentication auth
    ) {
        requireAdmin(auth);
        List<PromotionResponse> promotions = promotionService.getAdminPromotions(scope, status, search);
        return ApiResponse.ok(promotions, traceId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get admin promotion detail", description = "Query detail of a specific Global promotion campaign by UUID")
    public ApiResponse<PromotionResponse> getPromotion(
            @PathVariable UUID id,
            Authentication auth
    ) {
        requireAdmin(auth);
        PromotionResponse promotion = promotionService.getAdminPromotionById(id);
        return ApiResponse.ok(promotion, traceId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create Global or Store promotion", description = "Create a new platform-wide or store-scoped promotion campaign")
    public ApiResponse<PromotionResponse> createPromotion(
            @Valid @RequestBody CreatePromotionRequest request,
            Authentication auth
    ) {
        requireAdmin(auth);
        PromotionResponse created = ("SELLER".equalsIgnoreCase(request.getCreatorRole()) && request.getSellerId() != null)
                ? promotionService.createSellerPromotion(request.getSellerId(), request)
                : promotionService.createAdminPromotion(request);
        return ApiResponse.ok("Promotion saved successfully", created, traceId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update Global or Store promotion", description = "Update an existing platform-wide or store-scoped promotion campaign")
    public ApiResponse<PromotionResponse> updatePromotion(
            @PathVariable UUID id,
            @RequestBody UpdatePromotionRequest request,
            Authentication auth
    ) {
        requireAdmin(auth);
        PromotionResponse updated = ("SELLER".equalsIgnoreCase(request.getCreatorRole()) && request.getSellerId() != null)
                ? promotionService.updateSellerPromotion(request.getSellerId(), id, request)
                : promotionService.updateAdminPromotion(id, request);
        return ApiResponse.ok("Promotion updated successfully", updated, traceId());
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Toggle promotion status", description = "Update status of a platform promotion (ACTIVE, PAUSED, EXPIRED, INACTIVE)")
    public ApiResponse<PromotionResponse> updatePromotionStatus(
            @PathVariable UUID id,
            @RequestBody UpdatePromotionRequest request,
            Authentication auth
    ) {
        requireAdmin(auth);
        PromotionResponse updated = promotionService.updateAdminPromotionStatus(id, request.getStatus());
        return ApiResponse.ok("Promotion status updated successfully", updated, traceId());
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete or deactivate promotion", description = "Physically delete promotion if unused/unreferenced, otherwise soft-deactivate to INACTIVE")
    public ApiResponse<Void> deletePromotion(
            @PathVariable UUID id,
            Authentication auth
    ) {
        requireAdmin(auth);
        promotionService.deleteAdminPromotion(id);
        return ApiResponse.okMsg("Promotion deactivated successfully", traceId());
    }

    private void requireAdmin(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                    "Authentication required for admin promotion management");
        }
        if (!CurrentUser.isAdmin(auth)) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                    "Only administrators are authorized for admin promotion management");
        }
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}
