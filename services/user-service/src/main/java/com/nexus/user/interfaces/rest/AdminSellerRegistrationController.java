package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.AdminReviewSellerRegistrationRequest;
import com.nexus.user.application.dto.SellerRegistrationResponse;
import com.nexus.user.application.dto.TaxVerificationResult;
import com.nexus.user.application.service.AdminSellerRegistrationService;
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
@RequestMapping("/api/v1/admin/seller-registrations")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Seller Registrations", description = "Store Verification & Approval Back-office Management")
public class AdminSellerRegistrationController {

    private final AdminSellerRegistrationService adminSellerRegistrationService;

    @GetMapping
    @Operation(summary = "Search seller registrations", description = "Filter store registration requests by status and keyword")
    public ApiResponse<Page<SellerRegistrationResponse>> getRegistrations(
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "query", required = false) String query,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        Page<SellerRegistrationResponse> response = adminSellerRegistrationService.getRegistrations(status, query, pageable);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get registration details", description = "Retrieve full registration details including CCCD and tax verification")
    public ApiResponse<SellerRegistrationResponse> getRegistrationById(@PathVariable("id") UUID id) {
        SellerRegistrationResponse response = adminSellerRegistrationService.getRegistrationById(id);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/verify-tax/{taxCode}")
    @Operation(summary = "Verify tax code via VietQR", description = "Query VietQR API for tax code information (cached 24h)")
    public ApiResponse<TaxVerificationResult> verifyTaxCode(@PathVariable("taxCode") String taxCode) {
        TaxVerificationResult result = adminSellerRegistrationService.verifyTaxCode(taxCode);
        return ApiResponse.ok(result, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/{id}/review")
    @Operation(summary = "Review seller registration", description = "Approve or reject a store registration application. Approving automatically grants SELLER role, creates Store, and opens SELLER wallet.")
    public ApiResponse<SellerRegistrationResponse> reviewRegistration(
            Authentication auth,
            @PathVariable("id") UUID id,
            @Valid @RequestBody AdminReviewSellerRegistrationRequest request
    ) {
        UUID adminId = CurrentUser.id(auth);
        SellerRegistrationResponse response = adminSellerRegistrationService.reviewRegistration(adminId, id, request);
        String msg = "APPROVED".equalsIgnoreCase(request.action())
                ? "Store approved successfully. User role upgraded to SELLER and SELLER wallet created."
                : "Store registration rejected.";
        return ApiResponse.ok(msg, response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}

