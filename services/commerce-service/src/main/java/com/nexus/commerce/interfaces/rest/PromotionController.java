package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.application.service.PromotionService;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/promotions")
@RequiredArgsConstructor
@Tag(name = "Buyer Promotion Inquiry", description = "Public / Buyer APIs for discovering available vouchers and discount promotions")
public class PromotionController {

    private final PromotionService promotionService;

    @GetMapping
    @Operation(summary = "Get available promotions", description = "List all active, public, non-expired promotions for buyers with optional store/scope filter")
    public ApiResponse<List<PromotionResponse>> getPromotions(
            @RequestParam(required = false) UUID sellerId,
            @RequestParam(required = false) String scope
    ) {
        List<PromotionResponse> promotions = (sellerId == null && (scope == null || scope.isBlank()))
                ? promotionService.getAvailablePromotions()
                : promotionService.getAvailablePromotions(sellerId, scope);
        return ApiResponse.ok(promotions, traceId());
    }

    @GetMapping("/available")
    @Operation(summary = "Get available promotions alias", description = "List all active, public, non-expired promotions for buyers with optional store/scope filter")
    public ApiResponse<List<PromotionResponse>> getAvailablePromotions(
            @RequestParam(required = false) UUID sellerId,
            @RequestParam(required = false) String scope
    ) {
        List<PromotionResponse> promotions = (sellerId == null && (scope == null || scope.isBlank()))
                ? promotionService.getAvailablePromotions()
                : promotionService.getAvailablePromotions(sellerId, scope);
        return ApiResponse.ok(promotions, traceId());
    }

    @GetMapping("/active")
    @Operation(summary = "Get active promotions", description = "List all active, public, non-expired promotions for buyers with optional store/scope filter")
    public ApiResponse<List<PromotionResponse>> getActivePromotions(
            @RequestParam(required = false) UUID sellerId,
            @RequestParam(required = false) String scope
    ) {
        List<PromotionResponse> promotions = (sellerId == null && (scope == null || scope.isBlank()))
                ? promotionService.getAvailablePromotions()
                : promotionService.getAvailablePromotions(sellerId, scope);
        return ApiResponse.ok(promotions, traceId());
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}
