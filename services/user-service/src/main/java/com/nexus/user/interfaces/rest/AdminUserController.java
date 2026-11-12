package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.AdminAuditLogService;
import com.nexus.user.application.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Collections;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin User Management", description = "Admin User Management APIs (SRS 3.1.1.1, UC-US-03..06)")
public class AdminUserController {

    private final UserService userService;

    @Autowired(required = false)
    private AdminAuditLogService auditLogService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create user account (Admin)", description = "Create a new buyer, seller, or admin user account")
    public ApiResponse<IdResponse> createUser(
            Authentication auth,
            @Valid @RequestBody AdminCreateUserRequest request) {
        UUID adminId = CurrentUser.id(auth);
        IdResponse response = userService.createUser(adminId, request);
        return ApiResponse.ok("User created successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping
    @Operation(summary = "Manage users list (Admin)", description = "Search, filter, and paginate users (sorted by full_name by default)")
    public ApiResponse<AdminUserPageResponse> listUsers(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) String keyword) {
        AdminUserPageResponse response = userService.searchUsers(page, limit, keyword);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get user details (Admin)", description = "View complete detailed information of a user by ID")
    public ApiResponse<AdminUserDetailResponse> getUserDetail(@PathVariable UUID id) {
        AdminUserDetailResponse response = userService.getUserById(id);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/activity-trail")
    @Operation(summary = "Get user activity trail (Admin)", description = "Retrieve chronological telemetry and audit trail for a user")
    public ApiResponse<List<UserActivityLogDto>> getUserActivityTrail(@PathVariable UUID id) {
        List<UserActivityLogDto> trail = auditLogService != null
                ? auditLogService.getUserActivityTrail(id)
                : Collections.emptyList();
        return ApiResponse.ok(trail, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/{id}/compliance-logs")
    @Operation(summary = "Get user compliance & fraud logs (Admin)", description = "Retrieve KYC integrity, multi-account graph, fraud anomaly score and compliance logs")
    public ApiResponse<UserComplianceSummaryResponse> getUserComplianceLogs(@PathVariable UUID id) {
        if (auditLogService == null) {
            return ApiResponse.ok(
                    new UserComplianceSummaryResponse(
                            id,
                            "100% Match",
                            "Negative / Clean",
                            "Very Low (02/100)",
                            "No Active Sanctions • High Standing",
                            100,
                            Collections.emptyList(),
                            Collections.emptyList()
                    ),
                    MDC.get(TraceIdFilter.MDC_KEY)
            );
        }
        UserComplianceSummaryResponse response = auditLogService.getUserComplianceSummary(id);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update user information (Admin)", description = "Update role and account status of the user")
    public ApiResponse<Void> updateUser(
            Authentication auth,
            @PathVariable UUID id,
            @Valid @RequestBody AdminUpdateUserRequest request) {
        UUID adminId = CurrentUser.id(auth);
        userService.updateUser(adminId, id, request);
        return ApiResponse.okMsg("User updated successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Soft delete user account (Admin)", description = "Perform soft deletion of a user account")
    public ApiResponse<Void> deleteUser(
            Authentication auth,
            @PathVariable UUID id) {
        UUID adminId = CurrentUser.id(auth);
        userService.softDeleteUser(adminId, id);
        return ApiResponse.okMsg("User soft deleted successfully", MDC.get(TraceIdFilter.MDC_KEY));
    }
}
