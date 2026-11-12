package com.nexus.fulfillment.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.fulfillment.application.dto.*;
import com.nexus.fulfillment.application.service.SellerInventoryService;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/seller/inventory")
@RequiredArgsConstructor
public class SellerInventoryController {

    private final SellerInventoryService sellerInventoryService;

    @GetMapping
    public ApiResponse<PagedResponse<SellerInventoryItemDto>> getInventory(
            @RequestParam(required = false, defaultValue = "1") int page,
            @RequestParam(required = false, defaultValue = "10") int size,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID sellerId = resolveSellerId(auth, headerUserId);
        return ApiResponse.ok(sellerInventoryService.getSellerInventory(sellerId, status, category, search, page, size), traceId());
    }

    @PostMapping("/adjust")
    public ApiResponse<AdjustStockResponse> adjustStock(
            @Valid @RequestBody AdjustStockRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID sellerId = resolveSellerId(auth, headerUserId);
        String actorName = resolveActorName(auth);
        return ApiResponse.ok(sellerInventoryService.adjustStock(sellerId, actorName, request), traceId());
    }

    @PostMapping("/batch-adjust")
    public ApiResponse<List<SellerInventoryItemDto>> batchAdjustStock(
            @Valid @RequestBody BatchAdjustStockRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID sellerId = resolveSellerId(auth, headerUserId);
        String actorName = resolveActorName(auth);
        return ApiResponse.ok(sellerInventoryService.batchAdjustStock(sellerId, actorName, request), traceId());
    }

    @GetMapping("/audit-logs")
    public ApiResponse<PagedResponse<InventoryAuditLogDto>> getAuditLogs(
            @RequestParam(required = false, defaultValue = "1") int page,
            @RequestParam(required = false, defaultValue = "10") int size,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID skuId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID sellerId = resolveSellerId(auth, headerUserId);
        return ApiResponse.ok(sellerInventoryService.getInventoryAuditLogs(sellerId, type, search, skuId, page, size), traceId());
    }

    private UUID resolveSellerId(Authentication auth, String headerUserId) {
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId.trim());
            } catch (IllegalArgumentException ignored) {}
        }
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        if (auth != null && auth.isAuthenticated()) {
            try {
                return CurrentUser.id(auth);
            } catch (Exception ignored) {}
        }
        throw new BusinessException(FulfillmentErrorCode.UNAUTHORIZED, "Authentication required for seller inventory operations");
    }

    private String resolveActorName(Authentication auth) {
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            String name = jwt.getClaimAsString("name");
            if (name != null && !name.isBlank()) return name;
            String sub = jwt.getSubject();
            if (sub != null && !sub.isBlank()) return sub;
        }
        return "Đối tác bán hàng";
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
