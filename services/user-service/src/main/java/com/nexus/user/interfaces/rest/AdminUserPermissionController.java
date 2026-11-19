package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import com.nexus.user.application.dto.GrantUserPermissionRequest;
import com.nexus.user.application.dto.UserPermissionRecordResponse;
import com.nexus.user.application.dto.UserPermissionStatusResponse;
import com.nexus.user.application.service.UserPermissionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/**
 * Governance endpoints for managing DISPUTE_ASSIGN permission on eligible active ADMIN accounts.
 * Requires JWT ROLE_ADMIN and verified effective USER_PERMISSION_MANAGE authority in User Service DB.
 */
@RestController
@RequestMapping("/api/v1/admin/users/{userId}/permissions/dispute-assign")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin User Permission Governance", description = "Manage D10 DISPUTE_ASSIGN governance authority")
public class AdminUserPermissionController {

    private final UserPermissionService userPermissionService;

    @GetMapping
    @Operation(summary = "Inspect DISPUTE_ASSIGN status and audit history for an admin account")
    public ApiResponse<UserPermissionStatusResponse> getDisputeAssignStatus(
            Authentication auth,
            @PathVariable UUID userId
    ) {
        UUID callerId = CurrentUser.id(auth);
        UserPermissionStatusResponse response = userPermissionService.getDisputeAssignStatus(callerId, userId);
        return ApiResponse.ok(response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Grant DISPUTE_ASSIGN permission to another eligible active ADMIN")
    public ApiResponse<UserPermissionRecordResponse> grantDisputeAssign(
            Authentication auth,
            @PathVariable UUID userId,
            @Valid @RequestBody(required = false) GrantUserPermissionRequest request
    ) {
        UUID callerId = CurrentUser.id(auth);
        String reason = request != null ? request.reason() : null;
        UserPermissionRecordResponse response = userPermissionService.grantDisputeAssign(callerId, userId, reason);
        return ApiResponse.ok("DISPUTE_ASSIGN permission granted successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }

    @DeleteMapping
    @Operation(summary = "Revoke DISPUTE_ASSIGN permission from an ADMIN account")
    public ApiResponse<UserPermissionRecordResponse> revokeDisputeAssign(
            Authentication auth,
            @PathVariable UUID userId,
            @RequestParam(required = false) String reason,
            @Valid @RequestBody(required = false) GrantUserPermissionRequest body
    ) {
        UUID callerId = CurrentUser.id(auth);
        String resolvedReason = (body != null && body.reason() != null && !body.reason().isBlank())
                ? body.reason()
                : reason;
        UserPermissionRecordResponse response = userPermissionService.revokeDisputeAssign(callerId, userId, resolvedReason);
        return ApiResponse.ok("DISPUTE_ASSIGN permission revoked successfully", response, MDC.get(TraceIdFilter.MDC_KEY));
    }
}
