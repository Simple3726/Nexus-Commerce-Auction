package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.CreatePromotionRequest;
import com.nexus.commerce.application.dto.request.UpdatePromotionRequest;
import com.nexus.commerce.application.dto.response.PromotionResponse;
import com.nexus.commerce.application.service.PromotionService;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/promotions")
@RequiredArgsConstructor
public class AdminPromotionController {

    private final PromotionService promotionService;

    @GetMapping
    public ApiResponse<List<PromotionResponse>> getPromotions() {
        List<PromotionResponse> promotions = promotionService.getAllPromotions();
        return ApiResponse.ok(promotions, traceId());
    }

    @GetMapping("/{id}")
    public ApiResponse<PromotionResponse> getPromotion(@PathVariable UUID id) {
        PromotionResponse promotion = promotionService.getPromotionById(id);
        return ApiResponse.ok(promotion, traceId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<PromotionResponse> createPromotion(@Valid @RequestBody CreatePromotionRequest request) {
        PromotionResponse created = promotionService.createPromotion(request);
        return ApiResponse.ok("Promotion saved successfully", created, traceId());
    }

    @PutMapping("/{id}")
    public ApiResponse<PromotionResponse> updatePromotion(
            @PathVariable UUID id,
            @RequestBody UpdatePromotionRequest request
    ) {
        PromotionResponse updated = promotionService.updatePromotion(id, request);
        return ApiResponse.ok("Promotion updated successfully", updated, traceId());
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<PromotionResponse> updatePromotionStatus(
            @PathVariable UUID id,
            @RequestBody UpdatePromotionRequest request
    ) {
        PromotionResponse updated = promotionService.updatePromotion(id, request);
        return ApiResponse.ok("Promotion status updated successfully", updated, traceId());
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> deletePromotion(@PathVariable UUID id) {
        promotionService.deletePromotion(id);
        return ApiResponse.okMsg("Promotion deactivated successfully", traceId());
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}
