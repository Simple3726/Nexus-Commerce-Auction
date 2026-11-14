package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.ConfirmShippingRequest;
import com.nexus.commerce.application.dto.request.GetShippingOptionsRequest;
import com.nexus.commerce.application.dto.request.InitializeCheckoutRequest;
import com.nexus.commerce.application.dto.response.CheckoutResponse;
import com.nexus.commerce.application.dto.response.ShippingOptionResponse;
import com.nexus.commerce.application.service.CheckoutApplicationService;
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
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/checkout")
@RequiredArgsConstructor
@Tag(name = "Checkout Management", description = "APIs for managing checkout sessions")
public class CheckoutController {

    private final CheckoutApplicationService checkoutApplicationService;

    @PostMapping("/initialize")
    @Operation(summary = "Initialize checkout", description = "Initialize a new checkout session from the authenticated buyer's active cart")
    public ApiResponse<CheckoutResponse> initializeCheckout(
            @Valid @RequestBody(required = false) InitializeCheckoutRequest request,
            Authentication auth
    ) {
        requireBuyer(auth);
        UUID buyerId = CurrentUser.id(auth);
        CheckoutResponse response = checkoutApplicationService.initializeCheckout(buyerId, request);
        return ApiResponse.ok("Checkout session initialized", response, traceId());
    }

    @PostMapping("/{checkoutId}/shipping-options")
    @Operation(summary = "Get shipping options", description = "Query available carrier shipping options and fees for a checkout session")
    public ApiResponse<List<ShippingOptionResponse>> getShippingOptions(
            @PathVariable UUID checkoutId,
            @Valid @RequestBody GetShippingOptionsRequest request,
            Authentication auth
    ) {
        requireBuyer(auth);
        UUID buyerId = CurrentUser.id(auth);
        List<ShippingOptionResponse> options = checkoutApplicationService.getShippingOptions(buyerId, checkoutId, request);
        return ApiResponse.ok("Shipping options retrieved successfully", options, traceId());
    }

    @PostMapping("/{checkoutId}/confirm-shipping")
    @Operation(summary = "Confirm shipping", description = "Confirm selected shipping option, apply voucher, and recalculate checkout totals")
    public ApiResponse<CheckoutResponse> confirmShipping(
            @PathVariable UUID checkoutId,
            @Valid @RequestBody ConfirmShippingRequest request,
            Authentication auth
    ) {
        requireBuyer(auth);
        UUID buyerId = CurrentUser.id(auth);
        CheckoutResponse response = checkoutApplicationService.confirmShipping(buyerId, checkoutId, request);
        return ApiResponse.ok("Shipping option confirmed successfully", response, traceId());
    }

    private void requireBuyer(Authentication auth) {
        if (auth == null || !CurrentUser.canBuy(auth)) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                    "Only BUYER or SELLER role is authorized for checkout operations");
        }
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}
