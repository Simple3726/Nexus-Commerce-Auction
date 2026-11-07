package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.PayoutResponse;
import com.nexus.user.application.dto.WalletResponse;
import com.nexus.user.application.dto.WalletTransactionResponse;
import com.nexus.user.application.dto.WithdrawRequest;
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
}

