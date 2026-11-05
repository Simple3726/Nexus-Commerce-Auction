package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.CreateOrderRequest;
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
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
@Tag(name = "Order Management", description = "APIs for managing orders")
public class OrderController {

    private final OrderApplicationService orderApplicationService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Place order", description = "Place a new order from an active checkout session")
    public ApiResponse<OrderResponse> placeOrder(
            @Valid @RequestBody CreateOrderRequest request,
            Authentication auth,
            jakarta.servlet.http.HttpServletRequest servletRequest
    ) {
        requireBuyer(auth);
        UUID buyerId = CurrentUser.id(auth);
        String clientIp = resolveClientIp(servletRequest);
        OrderResponse response = orderApplicationService.placeOrder(buyerId, request, clientIp);
        return ApiResponse.ok("Order placed successfully", response, traceId());
    }

    private String resolveClientIp(jakarta.servlet.http.HttpServletRequest request) {
        if (request == null) {
            return "127.0.0.1";
        }
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isBlank()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "127.0.0.1";
    }

    private void requireBuyer(Authentication auth) {
        if (auth == null || !CurrentUser.isBuyer(auth)) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                    "Only BUYER role is authorized for order operations");
        }
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}

