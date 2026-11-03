package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.PaymentDetailResponse;
import com.nexus.commerce.application.dto.PaymentInitiateRequest;
import com.nexus.commerce.application.dto.PaymentInitiateResponse;
import com.nexus.commerce.application.dto.PaymentReturnResponse;
import com.nexus.commerce.application.service.PaymentService;
import com.nexus.commerce.application.service.PaymentWebhookService;
import com.nexus.commerce.infrastructure.config.VnPayProperties;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;
    private final PaymentWebhookService paymentWebhookService;
    private final VnPayProperties vnPayProperties;

    @PostMapping
    public ApiResponse<PaymentInitiateResponse> initiatePayment(
            @Valid @RequestBody PaymentInitiateRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth,
            HttpServletRequest httpRequest) {

        UUID userId = resolveUserId(auth, headerUserId);
        String clientIp = resolveClientIp(httpRequest);

        PaymentInitiateResponse response = paymentService.initiatePayment(request, userId, clientIp);
        return ApiResponse.ok("Payment initiated successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{paymentId}")
    public ApiResponse<PaymentDetailResponse> getPaymentById(
            @PathVariable UUID paymentId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth) {

        UUID userId = resolveUserId(auth, headerUserId);
        PaymentDetailResponse response = paymentService.getPaymentById(paymentId, userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/order/{orderId}/latest")
    public ApiResponse<PaymentDetailResponse> getLatestPaymentByOrderId(
            @PathVariable UUID orderId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth) {

        UUID userId = resolveUserId(auth, headerUserId);
        PaymentDetailResponse response = paymentService.getLatestPaymentByOrderId(orderId, userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/vnpay/return")
    public ResponseEntity<Void> handleVnPayReturn(@RequestParam Map<String, String> queryParams) {
        log.info("VNPAY Return URL hit with query params: {}", queryParams.keySet());

        PaymentReturnResponse result = paymentWebhookService.handleVnPayReturn(queryParams);

        String frontendBaseUrl = vnPayProperties.getFrontendReturnUrl() != null
                ? vnPayProperties.getFrontendReturnUrl()
                : "http://localhost:5173/payment/result";

        String targetRedirectUrl = UriComponentsBuilder.fromUriString(frontendBaseUrl)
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

    private UUID resolveUserId(Authentication auth, String headerUserId) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId);
            } catch (IllegalArgumentException ignored) {
            }
        }
        return null;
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
