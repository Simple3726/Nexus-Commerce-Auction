package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.request.AssignDisputeAdminRequest;
import com.nexus.commerce.application.dto.response.DisputeAssignmentResponse;
import com.nexus.commerce.application.service.DisputeAssignmentApplicationService;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * REST endpoints for listing, assigning, and revoking dispute admins on canonical disputes.
 * Enforces ADMIN JWT + live user-service DISPUTE_ASSIGN verification before DB mutations.
 */
@RestController
@RequestMapping("/api/v1/admin/disputes/{identifier}/assignments")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Dispute Assignments", description = "Manage authorized Dispute Admin/Moderator assignments (D10)")
public class AdminDisputeAssignmentController {

    private final DisputeAssignmentApplicationService applicationService;

    @GetMapping
    @Operation(summary = "List active dispute admin assignments")
    public ApiResponse<List<DisputeAssignmentResponse>> listAssignments(
            Authentication authentication,
            @PathVariable String identifier
    ) {
        UUID callerId = CurrentUser.id(authentication);
        List<DisputeAssignmentResponse> response = applicationService.listActiveAssignments(callerId, identifier);
        return ApiResponse.ok(response, traceId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Assign an eligible active ADMIN to a dispute (requires DISPUTE_ASSIGN)")
    public ApiResponse<DisputeAssignmentResponse> assignAdmin(
            Authentication authentication,
            @PathVariable String identifier,
            @Valid @RequestBody AssignDisputeAdminRequest request
    ) {
        UUID callerId = CurrentUser.id(authentication);
        DisputeAssignmentResponse response = applicationService.assignAdmin(callerId, identifier, request);
        return ApiResponse.ok("Dispute admin assigned successfully", response, traceId());
    }

    @DeleteMapping("/{assignmentId}")
    @Operation(summary = "Revoke an active dispute admin assignment (requires DISPUTE_ASSIGN)")
    public ApiResponse<DisputeAssignmentResponse> revokeAssignment(
            Authentication authentication,
            @PathVariable String identifier,
            @PathVariable UUID assignmentId,
            @RequestParam(required = false) @Size(max = 255) String reason,
            @Valid @RequestBody(required = false) RevokeAssignmentReasonRequest body
    ) {
        UUID callerId = CurrentUser.id(authentication);
        String resolvedReason = (body != null && body.reason() != null && !body.reason().isBlank())
                ? body.reason()
                : reason;
        DisputeAssignmentResponse response = applicationService.revokeAssignment(
                callerId,
                identifier,
                assignmentId,
                resolvedReason
        );
        return ApiResponse.ok("Dispute admin assignment revoked successfully", response, traceId());
    }

    public record RevokeAssignmentReasonRequest(
            @Size(max = 255, message = "reason must not exceed 255 characters")
            String reason
    ) {
    }

    private String traceId() {
        String traceId = MDC.get(TraceIdFilter.MDC_KEY);
        return traceId != null ? traceId : UUID.randomUUID().toString();
    }
}
