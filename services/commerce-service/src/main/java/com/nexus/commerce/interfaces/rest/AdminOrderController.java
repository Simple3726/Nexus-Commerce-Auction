package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.UpdateOrderStatusRequest;
import com.nexus.commerce.application.dto.response.AdminOrderAnalyticsResponse;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.service.OrderAnalyticsApplicationService;
import com.nexus.commerce.application.service.OrderApplicationService;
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
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/orders")
@RequiredArgsConstructor
@Tag(name = "Admin Order Management", description = "APIs for platform administrators to monitor, arbitrate, and manage all orders")
public class AdminOrderController {

    private final OrderApplicationService orderApplicationService;
    private final OrderAnalyticsApplicationService orderAnalyticsApplicationService;

    @GetMapping("/analytics")
    @Operation(summary = "Get platform order & GMV analytics", description = "Aggregate total GMV in VND, recent orders, top sellers, and revenue by category for Admin")
    public ApiResponse<AdminOrderAnalyticsResponse> getAdminOrderAnalytics(Authentication auth) {
        requireAdmin(auth);
        AdminOrderAnalyticsResponse analytics = orderAnalyticsApplicationService.getAdminAnalytics();
        return ApiResponse.ok(analytics, traceId());
    }

    @PostMapping("/analytics/backfill-categories")
    @Operation(summary = "Backfill missing category snapshots on order items", description = "Resolve missing categoryId/categoryName from catalog-service for historical order items")
    public ApiResponse<Integer> backfillCategories(Authentication auth) {
        requireAdmin(auth);
        int updated = orderAnalyticsApplicationService.backfillMissingCategories();
        return ApiResponse.ok("Backfilled category snapshots", updated, traceId());
    }

    @GetMapping
    @Operation(summary = "Get all platform orders", description = "Query all orders across platform with optional status filter and pagination")
    public ApiResponse<List<OrderResponse>> getAdminOrders(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit
    ) {
        List<OrderResponse> orders = orderApplicationService.getAdminOrders(status, page, limit);
        return ApiResponse.ok(orders, traceId());
    }

    @GetMapping("/by-auction/{auctionId}")
    @Operation(summary = "Find the platform order linked to an auction")
    public ApiResponse<OrderApplicationService.AuctionOrderReference> getAuctionOrder(
            @PathVariable UUID auctionId, Authentication auth) {
        requireAdmin(auth);
        return ApiResponse.ok(orderApplicationService.getAuctionOrderReference(auctionId), traceId());
    }

    @GetMapping("/{orderId}")
    @Operation(summary = "Get admin order detail", description = "Query detailed order information by UUID or orderNumber for admin")
    public ApiResponse<OrderResponse> getAdminOrderDetail(
            @PathVariable String orderId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID adminId = resolveAdminId(auth, headerUserId);
        OrderResponse order = orderApplicationService.getOrderDetail(adminId, "ADMIN", orderId);
        return ApiResponse.ok(order, traceId());
    }

    @PatchMapping("/{orderId}/status")
    @Operation(summary = "Admin update order status", description = "Arbitrate or force update order status (e.g. CANCELLED, REFUNDED, DELIVERED)")
    public ApiResponse<OrderResponse> updateAdminOrderStatus(
            @PathVariable String orderId,
            @Valid @RequestBody UpdateOrderStatusRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID adminId = resolveAdminId(auth, headerUserId);
        OrderResponse order = orderApplicationService.updateAdminOrderStatus(
                adminId, orderId, request.status(), request.note(), request.resumeCarrierSync()
        );
        return ApiResponse.ok("Order status updated by admin successfully", order, traceId());
    }

    private void requireAdmin(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || !CurrentUser.isAdmin(auth)) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "Admin role is required");
        }
    }

    private UUID resolveAdminId(Authentication auth, String headerUserId) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId.trim());
            } catch (IllegalArgumentException ignored) {
            }
        }
        return UUID.fromString("00000000-0000-0000-0000-000000000001");
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}

