package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.service.PaymentApplicationService;
import com.nexus.common.api.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
@Slf4j
@Tag(name = "Payment Management", description = "APIs for payment processing and gateway webhooks")
public class PaymentController {

    private final PaymentApplicationService paymentApplicationService;

    @GetMapping("/vnpay/ipn")
    @Operation(summary = "VNPay IPN Webhook", description = "Server-to-server webhook callback from VNPay")
    public ResponseEntity<Map<String, String>> vnpayIpn(@RequestParam Map<String, String> allParams) {
        log.info("Received VNPay IPN webhook: {}", allParams);
        Map<String, String> response = paymentApplicationService.processVnPayIpn(allParams);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/vnpay/return")
    @Operation(summary = "VNPay Return Callback", description = "Browser redirect callback from VNPay after user payment")
    public ApiResponse<Map<String, String>> vnpayReturn(@RequestParam Map<String, String> allParams) {
        log.info("Received VNPay return redirect: {}", allParams);
        String responseCode = allParams.getOrDefault("vnp_ResponseCode", "");
        boolean success = "00".equals(responseCode);
        String message = success ? "Payment succeeded" : "Payment failed with response code " + responseCode;
        return ApiResponse.ok(message, allParams, allParams.get("vnp_TxnRef"));
    }
}

