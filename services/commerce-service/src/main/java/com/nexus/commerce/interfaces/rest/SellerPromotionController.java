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
@RequestMapping("/api/v1/seller/promotions")
@RequiredArgsConstructor
@Tag(name = "Seller Promotion Management", description = "Store-level voucher and promotion management APIs for authenticated sellers")
public class SellerPromotionController {

    private final PromotionService promotionService;

    @GetMapping
    @Operation(summary = "Get store promotions", description = "Query promotions belonging strictly to the authenticated seller's store")
    public ApiResponse<List<PromotionResponse>> getSellerPromotions(
            @RequestParam(required = false) String scopeType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            Authentication auth
    ) {
        UUID sellerId = requireSeller(auth);
        List<PromotionResponse> promotions = promotionService.getSellerPromotions(sellerId, scopeType, status, search);
        return ApiResponse.ok(promotions, traceId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get store promotion detail", description = "Query detail of a specific store voucher belonging to the authenticated seller")
    public ApiResponse<PromotionResponse> getPromotion(
            @PathVariable UUID id,
            Authentication auth
    ) {
        UUID sellerId = requireSeller(auth);
        PromotionResponse promotion = promotionService.getSellerPromotionById(sellerId, id);
        return ApiResponse.ok(promotion, traceId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create store voucher", description = "Create a new store voucher campaign for the authenticated seller's store")
    public ApiResponse<PromotionResponse> createSellerPromotion(
            @Valid @RequestBody CreatePromotionRequest request,
            Authentication auth
    ) {
        UUID sellerId = requireSeller(auth);
        PromotionResponse created = promotionService.createSellerPromotion(sellerId, request);
        return ApiResponse.ok("Seller promotion created and activated successfully", created, traceId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update store voucher", description = "Update an existing store voucher belonging to the authenticated seller")
    public ApiResponse<PromotionResponse> updatePromotion(
            @PathVariable UUID id,
            @RequestBody UpdatePromotionRequest request,
            Authentication auth
    ) {
        UUID sellerId = requireSeller(auth);
        PromotionResponse updated = promotionService.updateSellerPromotion(sellerId, id, request);
        return ApiResponse.ok("Seller promotion updated successfully", updated, traceId());
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Toggle store voucher status", description = "Update status of a store voucher (ACTIVE, PAUSED, EXPIRED, INACTIVE)")
    public ApiResponse<PromotionResponse> updatePromotionStatus(
            @PathVariable UUID id,
            @RequestBody UpdatePromotionRequest request,
            Authentication auth
    ) {
        UUID sellerId = requireSeller(auth);
        PromotionResponse updated = promotionService.updateSellerPromotionStatus(sellerId, id, request.getStatus());
        return ApiResponse.ok("Seller promotion status updated successfully", updated, traceId());
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete or deactivate store voucher", description = "Physically delete store voucher if unused/unreferenced, otherwise soft-deactivate to INACTIVE")
    public ApiResponse<Void> deletePromotion(
            @PathVariable UUID id,
            Authentication auth
    ) {
        UUID sellerId = requireSeller(auth);
        promotionService.deleteSellerPromotion(sellerId, id);
        return ApiResponse.okMsg("Seller promotion deactivated successfully", traceId());
    }

    private UUID requireSeller(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                    "Authentication required for seller promotion management");
        }
        if (!CurrentUser.isSeller(auth)) {
            throw new BusinessException(CommerceErrorCode.COM_PROMOTION_FORBIDDEN,
                    "Only sellers are authorized for store promotion management");
        }
        return CurrentUser.id(auth);
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}
