package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.WalletService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/seller/wallet")
@RequiredArgsConstructor
@PreAuthorize("hasRole('SELLER')")
@Tag(name = "Seller Wallet", description = "Seller Store Wallet Management & Payout Requests")
public class SellerWalletController {

    private final WalletService walletService;

    @GetMapping
    @Operation(summary = "Get seller wallet", description = "Retrieve current authenticated seller's store revenue wallet")
    public ApiResponse<WalletResponse> getSellerWallet(Authentication auth) {
        UUID userId = CurrentUser.id(auth);
        WalletResponse response = walletService.getWalletByType(userId, "SELLER");
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/transactions")
    @Operation(summary = "Get seller wallet transactions", description = "Retrieve revenue and withdrawal history of seller wallet")
    public ApiResponse<Page<WalletTransactionResponse>> getSellerTransactions(
            Authentication auth,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        UUID userId = CurrentUser.id(auth);
        Page<WalletTransactionResponse> response = walletService.getWalletTransactions(userId, "SELLER", pageable);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/withdraw")
    @Operation(summary = "Seller revenue payout withdrawal", description = "Request payout from seller store wallet to bank account")
    public ApiResponse<PayoutResponse> requestSellerWithdrawal(
            Authentication auth,
            @Valid @RequestBody WithdrawRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        // Force walletType to SELLER
        WithdrawRequest sellerRequest = new WithdrawRequest(
                "SELLER",
                request.amount(),
                request.bankCode(),
                request.bankAccountNumber(),
                request.bankAccountHolder()
        );
        PayoutResponse response = walletService.requestWithdrawal(userId, sellerRequest);
        return ApiResponse.ok("Seller withdrawal request submitted successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/withdraw/request-otp")
    @Operation(summary = "Request seller withdrawal Email OTP", description = "Step 1 of self-service seller withdrawal: sends 6-digit OTP to email")
    public ApiResponse<WithdrawOtpInitiateResponse> requestSellerWithdrawalOtp(
            Authentication auth,
            @Valid @RequestBody WithdrawRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        WithdrawRequest sellerRequest = new WithdrawRequest(
                "SELLER",
                request.amount(),
                request.bankCode(),
                request.bankAccountNumber(),
                request.bankAccountHolder()
        );
        WithdrawOtpInitiateResponse response = walletService.requestWithdrawalOtp(userId, sellerRequest);
        return ApiResponse.ok("Seller withdrawal verification OTP sent to your email", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/withdraw/resend-otp")
    @Operation(summary = "Resend seller withdrawal Email OTP", description = "Resends 6-digit withdrawal OTP for seller store wallet")
    public ApiResponse<WithdrawOtpInitiateResponse> resendSellerWithdrawalOtp(Authentication auth) {
        UUID userId = CurrentUser.id(auth);
        WithdrawOtpInitiateResponse response = walletService.resendWithdrawalOtp(userId, "SELLER");
        return ApiResponse.ok("Seller withdrawal verification OTP resent to your email", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/withdraw/verify-otp")
    @Operation(summary = "Verify seller withdrawal Email OTP", description = "Step 2 of self-service seller withdrawal: verifies OTP and executes immediate payout")
    public ApiResponse<PayoutResponse> verifySellerWithdrawalOtp(
            Authentication auth,
            @Valid @RequestBody VerifyWithdrawOtpRequest request
    ) {
        UUID userId = CurrentUser.id(auth);
        VerifyWithdrawOtpRequest sellerVerify = new VerifyWithdrawOtpRequest("SELLER", request.otpCode());
        PayoutResponse response = walletService.verifyWithdrawalOtp(userId, sellerVerify);
        return ApiResponse.ok("Seller withdrawal verified and completed successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}

