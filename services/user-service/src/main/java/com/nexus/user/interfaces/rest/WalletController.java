package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.infrastructure.gateway.vnpay.VnPayProperties;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/wallets")
@RequiredArgsConstructor
@Tag(name = "Wallets", description = "Dual-Wallet Management (Buyer & Seller), VNPay Top-up & Payouts")
public class WalletController {

    private final WalletService walletService;
    private final VnPayProperties vnPayProperties;

    @GetMapping("/me")
    @Operation(summary = "Get my wallets", description = "Retrieve all wallets (BUYER and/or SELLER) owned by the current authenticated user")
    public ApiResponse<List<WalletResponse>> getMyWallets(Authentication auth) {
        UUID userId = CurrentUser.id(auth);
        List<WalletResponse> wallets = walletService.getMyWallets(userId);
        return ApiResponse.ok(wallets, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/me/{type}")
    @Operation(summary = "Get wallet by type", description = "Retrieve specific wallet (BUYER or SELLER) of the current user")
    public ApiResponse<WalletResponse> getWalletByType(Authentication auth, @PathVariable("type") String walletType) {
        UUID userId = CurrentUser.id(auth);
        WalletResponse wallet = walletService.getWalletByType(userId, walletType);
        return ApiResponse.ok(wallet, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/me/{type}/transactions")
    @Operation(summary = "Get wallet transactions", description = "Retrieve transaction history of the specified wallet")
    public ApiResponse<Page<WalletTransactionResponse>> getWalletTransactions(
            Authentication auth,
            @PathVariable("type") String walletType,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = CurrentUser.id(auth);
        Page<WalletTransactionResponse> transactions = walletService.getWalletTransactions(userId, walletType, pageable);
        return ApiResponse.ok(transactions, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/top-up")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Initiate wallet top-up via VNPay", description = "Generates VNPay payment URL for topping up Buyer or Seller wallet")
    public ApiResponse<TopUpInitiateResponse> initiateTopUp(
            Authentication auth,
            @Valid @RequestBody TopUpRequest request,
            HttpServletRequest servletRequest
    ) {
        UUID userId = CurrentUser.id(auth);
        String clientIp = getClientIp(servletRequest);
        TopUpInitiateResponse response = walletService.initiateTopUp(userId, request, clientIp);
        return ApiResponse.ok("VNPay top-up session initiated successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/vnpay-ipn")
    @Operation(summary = "VNPay Webhook IPN Callback", description = "Server-to-server callback endpoint invoked asynchronously by VNPay")
    public VnPayIpnResponse handleVnPayIpn(@RequestParam Map<String, String> params) {
        return walletService.processVnpayIpn(params);
    }

    @GetMapping("/top-up/vnpay-return")
    @Operation(summary = "VNPay Return URL Redirect", description = "Handles browser redirect from VNPay, updates wallet idempotently, and forwards to frontend")
    public void handleVnPayReturn(
            @RequestParam Map<String, String> params,
            HttpServletResponse response
    ) throws IOException {
        String frontendUrl = vnPayProperties.getFrontendReturnUrl();
        try {
            WalletResponse wallet = walletService.verifyVnpayReturn(params);
            String txnRef = params.getOrDefault("vnp_TxnRef", "");
            String responseCode = params.getOrDefault("vnp_ResponseCode", "");
            String vnpAmount = params.getOrDefault("vnp_Amount", "");
            String bankCode = params.getOrDefault("vnp_BankCode", "");

            boolean isSuccessCode = "00".equals(responseCode);
            StringBuilder redirectUrl = new StringBuilder(frontendUrl)
                    .append("?status=").append(isSuccessCode ? "success" : "failed")
                    .append("&txnRef=").append(txnRef)
                    .append("&responseCode=").append(responseCode);

            if (vnpAmount != null && !vnpAmount.isBlank()) {
                try {
                    redirectUrl.append("&amount=").append(Long.parseLong(vnpAmount) / 100);
                } catch (NumberFormatException ignored) {}
            }
            if (bankCode != null && !bankCode.isBlank()) {
                redirectUrl.append("&bankCode=").append(bankCode);
            }
            if (wallet != null && wallet.availableBalance() != null) {
                redirectUrl.append("&balance=").append(wallet.availableBalance());
            }

            response.sendRedirect(redirectUrl.toString());
        } catch (Exception e) {
            log.error("Error processing VNPay return: {}", e.getMessage());
            String txnRef = params.getOrDefault("vnp_TxnRef", "");
            response.sendRedirect(frontendUrl + "?status=failed&txnRef=" + txnRef + "&error=" + e.getMessage());
        }
    }

    @PostMapping("/top-up/vnpay-verify")
    @Operation(summary = "Verify VNPay Return Params (Direct API)", description = "Allows frontend to verify return query params directly via REST API")
    public ApiResponse<WalletResponse> verifyVnPayReturnDirect(
            Authentication auth,
            @RequestBody Map<String, String> params
    ) {
        UUID userId = auth != null ? CurrentUser.id(auth) : null;
        WalletResponse wallet = userId != null
                ? walletService.verifyVnpayReturn(userId, params)
                : walletService.verifyVnpayReturn(params);
        return ApiResponse.ok("Wallet top-up verified and credited successfully", wallet, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/withdraw")
    @Operation(summary = "Request wallet withdrawal (Payout)", description = "Submit a request to withdraw funds from Buyer or Seller wallet to verified bank account")
    public ApiResponse<PayoutResponse> requestWithdrawal(
            Authentication auth,
            @Valid @RequestBody WithdrawRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        PayoutResponse response = walletService.requestWithdrawal(userId, request);
        return ApiResponse.ok("Withdrawal request submitted successfully and is awaiting review", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/withdraw/request-otp")
    @Operation(summary = "Request withdrawal Email OTP", description = "Step 1 of self-service withdrawal: validates balance and sends a 6-digit OTP to user's email")
    public ApiResponse<WithdrawOtpInitiateResponse> requestWithdrawalOtp(
            Authentication auth,
            @Valid @RequestBody WithdrawRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        WithdrawOtpInitiateResponse response = walletService.requestWithdrawalOtp(userId, request);
        return ApiResponse.ok("Withdrawal verification OTP sent to your email", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/withdraw/resend-otp")
    @Operation(summary = "Resend withdrawal Email OTP", description = "Resends a fresh 6-digit withdrawal OTP after 60s cooldown")
    public ApiResponse<WithdrawOtpInitiateResponse> resendWithdrawalOtp(
            Authentication auth,
            @RequestBody(required = false) ResendWithdrawOtpRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        String walletType = request != null ? request.walletType() : "BUYER";
        WithdrawOtpInitiateResponse response = walletService.resendWithdrawalOtp(userId, walletType);
        return ApiResponse.ok("Withdrawal verification OTP resent to your email", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/withdraw/verify-otp")
    @Operation(summary = "Verify withdrawal Email OTP", description = "Step 2 of self-service withdrawal: verifies OTP and executes immediate payout without admin review")
    public ApiResponse<PayoutResponse> verifyWithdrawalOtp(
            Authentication auth,
            @Valid @RequestBody VerifyWithdrawOtpRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        PayoutResponse response = walletService.verifyWithdrawalOtp(userId, request);
        return ApiResponse.ok("Withdrawal verified and completed successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/payouts/me")
    @Operation(summary = "Get my payout requests", description = "List all withdrawal requests submitted by the current user")
    public ApiResponse<Page<PayoutResponse>> getMyPayouts(
            Authentication auth,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = CurrentUser.id(auth);
        Page<PayoutResponse> payouts = walletService.getMyPayoutRequests(userId, pageable);
        return ApiResponse.ok(payouts, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/pay-order")
    @Operation(summary = "Pay order from Buyer wallet (Escrow)", description = "Deducts funds from Buyer wallet for an order or auction settlement")
    public ApiResponse<WalletEscrowResponse> payOrderFromWallet(
            Authentication auth,
            @Valid @RequestBody PayOrderFromWalletRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        WalletEscrowResponse response = walletService.payOrderFromWallet(userId, request);
        return ApiResponse.ok("Order payment processed from Buyer wallet successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    private String getClientIp(HttpServletRequest request) {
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
        return ip;
    }
}

