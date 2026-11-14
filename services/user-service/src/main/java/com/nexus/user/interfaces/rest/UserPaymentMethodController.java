package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.UserPaymentMethodRequest;
import com.nexus.user.application.dto.UserPaymentMethodResponse;
import com.nexus.user.application.service.UserPaymentMethodService;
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
@RequestMapping("/api/v1/users/payment-methods")
@RequiredArgsConstructor
@Tag(name = "User Payment Methods", description = "Bank Account & VietQR Payment Method Management for Escrow Refunds and Seller Payouts")
public class UserPaymentMethodController {

    private final UserPaymentMethodService userPaymentMethodService;

    @GetMapping
    @Operation(summary = "List user payment methods", description = "Retrieve all saved bank accounts of the authenticated user, ordered by default status and creation time")
    public ApiResponse<List<UserPaymentMethodResponse>> getPaymentMethods(Authentication auth) {
        UUID userId = CurrentUser.id(auth);
        List<UserPaymentMethodResponse> paymentMethods = userPaymentMethodService.getPaymentMethods(userId);
        return ApiResponse.ok(paymentMethods, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get payment method detail", description = "Retrieve details of a specific saved payment method")
    public ApiResponse<UserPaymentMethodResponse> getPaymentMethodById(
            Authentication auth,
            @PathVariable("id") UUID id) {
        UUID userId = CurrentUser.id(auth);
        UserPaymentMethodResponse paymentMethod = userPaymentMethodService.getPaymentMethodById(userId, id);
        return ApiResponse.ok(paymentMethod, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add new payment method", description = "Link a new bank account for auction deposit refunds and seller payouts")
    public ApiResponse<UserPaymentMethodResponse> createPaymentMethod(
            Authentication auth,
            @Valid @RequestBody UserPaymentMethodRequest request) {
        UUID userId = CurrentUser.id(auth);
        UserPaymentMethodResponse created = userPaymentMethodService.createPaymentMethod(userId, request);
        return ApiResponse.ok("Payment method created successfully", created, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update payment method", description = "Update an existing saved bank account")
    public ApiResponse<UserPaymentMethodResponse> updatePaymentMethod(
            Authentication auth,
            @PathVariable("id") UUID id,
            @Valid @RequestBody UserPaymentMethodRequest request) {
        UUID userId = CurrentUser.id(auth);
        UserPaymentMethodResponse updated = userPaymentMethodService.updatePaymentMethod(userId, id, request);
        return ApiResponse.ok("Payment method updated successfully", updated, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @RequestMapping(value = "/{id}/default", method = {RequestMethod.PUT, RequestMethod.PATCH})
    @Operation(summary = "Set default payment method", description = "Mark a saved bank account as the primary default payout/refund method")
    public ApiResponse<UserPaymentMethodResponse> setDefaultPaymentMethod(
            Authentication auth,
            @PathVariable("id") UUID id) {
        UUID userId = CurrentUser.id(auth);
        UserPaymentMethodResponse updated = userPaymentMethodService.setDefaultPaymentMethod(userId, id);
        return ApiResponse.ok("Default payment method updated successfully", updated, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete payment method", description = "Remove a saved bank account; automatically promotes another account if the deleted one was default")
    public ApiResponse<Void> deletePaymentMethod(
            Authentication auth,
            @PathVariable("id") UUID id) {
        UUID userId = CurrentUser.id(auth);
        userPaymentMethodService.deletePaymentMethod(userId, id);
        return ApiResponse.okMsg("Payment method deleted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }
}
