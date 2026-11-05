package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.PaymentDetailResponse;
import com.nexus.commerce.application.dto.PaymentInitiateRequest;
import com.nexus.commerce.application.dto.PaymentInitiateResponse;
import com.nexus.commerce.application.dto.PaymentReturnResponse;
import com.nexus.commerce.application.dto.VnPayIpnResponse;
import com.nexus.commerce.application.service.PaymentService;
import com.nexus.commerce.application.service.PaymentWebhookService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.config.VnPayProperties;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
@Tag(name = "Payment Management", description = "APIs for payment processing, status inquiry, and gateway callbacks")
public class PaymentController {

    private final PaymentService paymentService;
    private final PaymentWebhookService paymentWebhookService;
    private final VnPayProperties vnPayProperties;

    @PostMapping
    @Operation(summary = "Initiate payment", description = "Create a new payment attempt for an order")
    public ApiResponse<PaymentInitiateResponse> initiatePayment(
            @Valid @RequestBody PaymentInitiateRequest request,
            Authentication auth,
            HttpServletRequest httpRequest) {

        UUID userId = resolveAuthenticatedUserId(auth);
        String clientIp = resolveClientIp(httpRequest);

        PaymentInitiateResponse response = paymentService.initiatePayment(request, userId, clientIp);
        return ApiResponse.ok("Payment initiated successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{paymentId}")
    @Operation(summary = "Get payment details", description = "Get payment attempt details by paymentId")
    public ApiResponse<PaymentDetailResponse> getPaymentById(
            @PathVariable UUID paymentId,
            Authentication auth) {

        UUID userId = resolveAuthenticatedUserId(auth);
        PaymentDetailResponse response = paymentService.getPaymentById(paymentId, userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/order/{orderId}/latest")
    @Operation(summary = "Get latest payment for order", description = "Get latest payment attempt by orderId")
    public ApiResponse<PaymentDetailResponse> getLatestPaymentByOrderId(
            @PathVariable UUID orderId,
            Authentication auth) {

        UUID userId = resolveAuthenticatedUserId(auth);
        PaymentDetailResponse response = paymentService.getLatestPaymentByOrderId(orderId, userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/vnpay/return")
    @Operation(summary = "VNPay return redirect", description = "Handle browser return from VNPay and redirect to Frontend")
    public ResponseEntity<Void> handleVnPayReturn(@RequestParam Map<String, String> queryParams) {
        log.info("VNPAY Return URL hit with query params: {}", queryParams.keySet());

        String frontendBaseUrl = vnPayProperties.getFrontendReturnUrl();
        if (frontendBaseUrl == null || frontendBaseUrl.isBlank()) {
            throw new IllegalStateException("vnpay.frontend-return-url must be configured for VNPAY return redirect");
        }

        PaymentReturnResponse result = paymentWebhookService.handleVnPayReturn(queryParams);

        String targetRedirectUrl = UriComponentsBuilder.fromUriString(frontendBaseUrl.trim())
                .queryParam("orderId", result.getOrderId())
                .queryParam("orderNumber", result.getOrderNumber())
                .queryParam("providerRef", result.getProviderRef())
                .queryParam("amount", result.getAmount())
                .queryParam("status", result.getStatus())
                .queryParam("success", result.isSuccess())
                .queryParam("code", result.getResponseCode())
                .build()
                .toUriString();

        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(targetRedirectUrl))
                .build();
    }

    @GetMapping(value = "/vnpay/ipn", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "VNPay IPN webhook alias", description = "Alternative server-to-server webhook endpoint for VNPay")
    public ResponseEntity<VnPayIpnResponse> handleVnPayIpn(@RequestParam Map<String, String> queryParams) {
        log.info("Received VNPAY IPN webhook via /api/v1/payments/vnpay/ipn with params: {}", queryParams.keySet());
        VnPayIpnResponse response = paymentWebhookService.handleVnPayIpn(queryParams);
        return ResponseEntity.ok(response);
    }

    private UUID resolveAuthenticatedUserId(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof Jwt)) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN, "Valid JWT authentication is required");
        }
        return CurrentUser.id(auth);
    }

    private String resolveClientIp(HttpServletRequest request) {
        String ip = request.getHeader("X-Forwarded-For");
        if (ip == null || ip.isBlank() || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getHeader("Proxy-Client-IP");
        }
        if (ip == null || ip.isBlank() || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getHeader("WL-Proxy-Client-IP");
        }
        if (ip == null || ip.isBlank() || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getRemoteAddr();
        }
        if (ip != null && ip.contains(",")) {
            ip = ip.split(",")[0].trim();
        }
        return ip != null ? ip : "127.0.0.1";
    }
}
