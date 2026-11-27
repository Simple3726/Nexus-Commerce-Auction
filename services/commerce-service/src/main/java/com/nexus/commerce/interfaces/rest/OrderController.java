package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.CancelOrderRequest;
import com.nexus.commerce.application.dto.request.CreateOrderRequest;
import com.nexus.commerce.application.dto.request.EnsureAuctionOrderRequest;
import com.nexus.commerce.application.dto.request.RequestOrderRefundRequest;
import com.nexus.commerce.application.dto.request.UpdateOrderShippingAddressRequest;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.dto.response.RefundOrderResponse;
import com.nexus.commerce.application.service.OrderApplicationService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
@Tag(name = "Order Management", description = "APIs for creating, querying, and managing orders")
public class OrderController {

    private final OrderApplicationService orderApplicationService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Place order", description = "Place a new order from an active checkout session")
    public ApiResponse<OrderResponse> placeOrder(
            @Valid @RequestBody CreateOrderRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth,
            HttpServletRequest servletRequest
    ) {
        requireBuyer(auth, headerRole);
        UUID buyerId = resolveUserId(auth, headerUserId);
        String clientIp = resolveClientIp(servletRequest);
        OrderResponse response = orderApplicationService.placeOrder(buyerId, request, clientIp);
        return ApiResponse.ok("Order placed successfully", response, traceId());
    }

    @PostMapping("/auction-settlement")
    @Operation(summary = "Ensure auction settlement order", description = "Get or idempotently initialize the buyer's PENDING_PAYMENT order for a won auction")
    public ApiResponse<OrderResponse> ensureAuctionOrder(
            @Valid @RequestBody EnsureAuctionOrderRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth,
            HttpServletRequest servletRequest
    ) {
        requireBuyer(auth, headerRole);
        UUID buyerId = resolveUserId(auth, headerUserId);
        String clientIp = resolveClientIp(servletRequest);
        OrderResponse response = orderApplicationService.ensureAuctionOrder(buyerId, request, clientIp);
        return ApiResponse.ok(response, traceId());
    }

    @RequestMapping(value = "/{orderId}/shipping-address", method = {RequestMethod.PATCH, RequestMethod.PUT})
    @Operation(summary = "Update pending order shipping address", description = "Update shipping address on a PENDING_PAYMENT order before completing payment")
    public ApiResponse<OrderResponse> updateOrderShippingAddress(
            @PathVariable String orderId,
            @RequestBody(required = false) UpdateOrderShippingAddressRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth
    ) {
        requireBuyer(auth, headerRole);
        UUID buyerId = resolveUserId(auth, headerUserId);
        OrderResponse response = orderApplicationService.updateOrderShippingAddress(buyerId, orderId, request);
        return ApiResponse.ok("Cập nhật địa chỉ giao hàng thành công", response, traceId());
    }

    @GetMapping
    @Operation(summary = "Get buyer orders", description = "Query all orders placed by the current buyer with optional status filter")
    public ApiResponse<List<OrderResponse>> getOrders(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth
    ) {
        requireBuyer(auth, headerRole);
        UUID buyerId = resolveUserId(auth, headerUserId);
        List<OrderResponse> orders = orderApplicationService.getBuyerOrders(buyerId, status, page, limit);
        return ApiResponse.ok(orders, traceId());
    }

    @GetMapping("/{orderId}")
    @Operation(summary = "Get order detail", description = "Get detailed order information by UUID or orderNumber")
    public ApiResponse<OrderResponse> getOrderDetail(
            @PathVariable String orderId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth
    ) {
        UUID userId = resolveUserId(auth, headerUserId);
        String role = resolveUserRole(auth, headerRole);
        OrderResponse response = orderApplicationService.getOrderDetail(userId, role, orderId);
        return ApiResponse.ok(response, traceId());
    }

    @PatchMapping("/{orderId}/cancel")
    @Operation(summary = "Cancel order", description = "Cancel order if in cancellable status")
    public ApiResponse<OrderResponse> cancelOrder(
            @PathVariable String orderId,
            @RequestBody(required = false) CancelOrderRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth
    ) {
        UUID userId = resolveUserId(auth, headerUserId);
        String role = resolveUserRole(auth, headerRole);
        String reason = request != null ? request.reason() : "Cancelled by buyer";
        OrderResponse response = orderApplicationService.cancelOrder(userId, role, orderId, reason);
        return ApiResponse.ok("Order cancelled successfully", response, traceId());
    }

    @PostMapping("/{orderId}/pay-wallet")
    @Operation(summary = "Pay pending order with Nexus Wallet", description = "Pays pending order using Nexus BUYER wallet, atomically settling any 10% held auction deposit and debiting the remaining balance")
    public ApiResponse<OrderResponse> payOrderWithWallet(
            @PathVariable String orderId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth
    ) {
        requireBuyer(auth, headerRole);
        UUID buyerId = resolveUserId(auth, headerUserId);
        OrderResponse response = orderApplicationService.payOrderWithWallet(buyerId, orderId);
        return ApiResponse.ok("Thanh toán đơn hàng bằng Ví Nexus thành công", response, traceId());
    }

    @PostMapping("/{orderId}/refund")
    @Operation(summary = "Request order refund / return", description = "Buyer requests refund or return, registers dispute record and locks order")
    public ApiResponse<RefundOrderResponse> requestRefund(
            @PathVariable String orderId,
            @RequestBody(required = false) RequestOrderRefundRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerRole,
            Authentication auth
    ) {
        requireBuyer(auth, headerRole);
        UUID buyerId = resolveUserId(auth, headerUserId);
        RefundOrderResponse response = orderApplicationService.requestOrderRefund(buyerId, orderId, request);
        return ApiResponse.ok("Yêu cầu hoàn tiền đã được tiếp nhận thành công", response, traceId());
    }

    private void requireBuyer(Authentication auth, String headerRole) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            if (!CurrentUser.canBuy(auth)) {
                throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                        "Only BUYER or SELLER role is authorized for order operations");
            }
            return;
        }
        if (headerRole != null && !headerRole.isBlank()) {
            String r = headerRole.trim().toUpperCase();
            if (!"BUYER".equals(r) && !"SELLER".equals(r)) {
                throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                        "Only BUYER or SELLER role is authorized for order operations");
            }
        }
    }

    private UUID resolveUserId(Authentication auth, String headerUserId) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId.trim());
            } catch (IllegalArgumentException ignored) {
            }
        }
        if (auth != null && CurrentUser.canBuy(auth)) {
            return CurrentUser.id(auth);
        }
        throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                "Authentication required for order operations");
    }

    private String resolveUserRole(Authentication auth, String headerRole) {
        if (headerRole != null && !headerRole.isBlank()) {
            return headerRole.trim().toUpperCase();
        }
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            String role = CurrentUser.role(auth);
            if (role != null && !role.isBlank()) {
                return role.trim().toUpperCase();
            }
        }
        return "BUYER";
    }

    private String resolveClientIp(HttpServletRequest request) {
        if (request == null) {
            return "127.0.0.1";
        }
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isBlank()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "127.0.0.1";
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}