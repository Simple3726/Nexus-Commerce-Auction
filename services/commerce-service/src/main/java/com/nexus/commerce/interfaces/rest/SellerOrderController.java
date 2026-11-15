package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.UpdateOrderStatusRequest;
import com.nexus.commerce.application.dto.response.AnalyticsTimeframe;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.dto.response.SellerOrderAnalyticsResponse;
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
@RequestMapping("/api/v1/seller/orders")
@RequiredArgsConstructor
@Tag(name = "Seller Order Management", description = "APIs for sellers to monitor and manage store orders")
public class SellerOrderController {

    private final OrderApplicationService orderApplicationService;
    private final OrderAnalyticsApplicationService orderAnalyticsApplicationService;

    @GetMapping("/analytics")
    @Operation(summary = "Get seller order & revenue analytics", description = "Aggregate seller revenue, order counts, completion rate, and chart series by timeframe (7D, 30D, 90D, 1Y)")
    public ApiResponse<SellerOrderAnalyticsResponse> getSellerOrderAnalytics(
            @RequestParam(required = false) String timeframe,
            @RequestParam(required = false) String range,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID sellerId = resolveSellerId(auth, headerUserId);
        AnalyticsTimeframe parsedTimeframe = AnalyticsTimeframe.fromParams(timeframe, range);
        SellerOrderAnalyticsResponse analytics = orderAnalyticsApplicationService.getSellerAnalytics(sellerId, parsedTimeframe);
        return ApiResponse.ok(analytics, traceId());
    }

    @GetMapping
    @Operation(summary = "Get seller orders", description = "Query orders that contain items belonging to authenticated seller")
    public ApiResponse<List<OrderResponse>> getSellerOrders(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID sellerId = resolveSellerId(auth, headerUserId);
        List<OrderResponse> orders = orderApplicationService.getSellerOrders(sellerId, status, page, limit);
        return ApiResponse.ok(orders, traceId());
    }

    @GetMapping("/{orderId}")
    @Operation(summary = "Get seller order detail", description = "Retrieve single order detail for seller")
    public ApiResponse<OrderResponse> getSellerOrderDetail(
            @PathVariable String orderId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID sellerId = resolveSellerId(auth, headerUserId);
        OrderResponse order = orderApplicationService.getOrderDetail(sellerId, "SELLER", orderId);
        return ApiResponse.ok(order, traceId());
    }

    @PatchMapping("/{orderId}/status")
    @Operation(summary = "Update seller order status", description = "Update order status (e.g. PROCESSING, SHIPPED, DELIVERED)")
    public ApiResponse<OrderResponse> updateSellerOrderStatus(
            @PathVariable String orderId,
            @Valid @RequestBody UpdateOrderStatusRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID sellerId = resolveSellerId(auth, headerUserId);
        OrderResponse order = orderApplicationService.updateSellerOrderStatus(
                sellerId, orderId, request.status(), request.note()
        );
        return ApiResponse.ok("Order status updated successfully", order, traceId());
    }

    private UUID resolveSellerId(Authentication auth, String headerUserId) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId.trim());
            } catch (IllegalArgumentException ignored) {
            }
        }
        if (auth != null && CurrentUser.isSeller(auth)) {
            return CurrentUser.id(auth);
        }
        throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                "Authentication required for seller order operations");
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}

