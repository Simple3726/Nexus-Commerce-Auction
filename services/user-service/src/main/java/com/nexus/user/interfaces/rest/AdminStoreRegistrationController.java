package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.StoreRegistrationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/store-registrations")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Store Approvals", description = "Admin Store KYC & Merchant Registration Approval APIs")
public class AdminStoreRegistrationController {

    private final StoreRegistrationService storeRegistrationService;

    @GetMapping
    @Operation(summary = "List store registrations (Admin)", description = "Search, filter by status, and paginate store registration applications")
    public ApiResponse<AdminStoreRegistrationPageResponse> listRegistrations(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "15") int limit,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status) {
        AdminStoreRegistrationPageResponse response = storeRegistrationService.listRegistrations(keyword, status, page, limit);
        return ApiResponse.ok("Store registrations retrieved successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get store registration detail (Admin)", description = "View full KYC and warehouse details of a store application")
    public ApiResponse<AdminStoreRegistrationDetailResponse> getRegistrationDetail(@PathVariable UUID id) {
        AdminStoreRegistrationDetailResponse response = storeRegistrationService.getRegistrationDetail(id);
        return ApiResponse.ok("Store registration detail retrieved successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/{id}/approve")
    @Operation(summary = "Approve store registration (Admin)", description = "Approve application and promote user role to SELLER")
    public ApiResponse<StoreRegistrationResponse> approveRegistration(
            Authentication auth,
            @PathVariable UUID id) {
        UUID adminId = CurrentUser.id(auth);
        StoreRegistrationResponse response = storeRegistrationService.approveRegistration(adminId, id);
        return ApiResponse.ok("Store registration approved successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping("/{id}/reject")
    @Operation(summary = "Reject store registration (Admin)", description = "Reject application with a specific reason")
    public ApiResponse<StoreRegistrationResponse> rejectRegistration(
            Authentication auth,
            @PathVariable UUID id,
            @Valid @RequestBody(required = false) AdminReviewStoreRegistrationRequest request) {
        UUID adminId = CurrentUser.id(auth);
        String reason = request != null ? request.reason() : null;
        StoreRegistrationResponse response = storeRegistrationService.rejectRegistration(adminId, id, reason);
        return ApiResponse.ok("Store registration rejected", response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}
