package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.UpdateOrderStatusRequest;
import com.nexus.commerce.application.dto.response.OrderResponse;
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

