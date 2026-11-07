package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.AdminReviewPayoutRequest;
import com.nexus.user.application.dto.PayoutResponse;
import com.nexus.user.application.service.AdminPayoutService;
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
@RequestMapping("/api/v1/admin/payouts")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Payouts", description = "Back-office Withdrawal & Payout Processing Management")
public class AdminPayoutController {

    private final AdminPayoutService adminPayoutService;

    @GetMapping
    @Operation(summary = "List payout requests", description = "Filter payout requests by status (PENDING, COMPLETED, REJECTED)")
    public ApiResponse<Page<PayoutResponse>> getPayoutRequests(
            @RequestParam(value = "status", required = false) String status,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        Page<PayoutResponse> payouts = adminPayoutService.getPayoutRequests(status, pageable);
        return ApiResponse.ok(payouts, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get payout request detail", description = "Retrieve specific payout request details")
    public ApiResponse<PayoutResponse> getPayoutById(@PathVariable("id") UUID id) {
        PayoutResponse payout = adminPayoutService.getPayoutById(id);
        return ApiResponse.ok(payout, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/{id}/review")
    @Operation(summary = "Process payout request", description = "Approve (COMPLETED) and debit wallet balance, or REJECT and release held funds")
    public ApiResponse<PayoutResponse> reviewPayout(
            Authentication auth,
            @PathVariable("id") UUID id,
            @Valid @RequestBody AdminReviewPayoutRequest request
    ) {
        UUID adminId = CurrentUser.id(auth);
        PayoutResponse response = adminPayoutService.reviewPayout(adminId, id, request);
        String msg = "COMPLETED".equalsIgnoreCase(request.action())
                ? "Payout marked as completed and wallet debited"
                : "Payout request rejected and held funds released";
        return ApiResponse.ok(msg, response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}

