package com.nexus.notification.chat.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.notification.chat.application.service.ComplaintAssignmentSyncService;
import com.nexus.notification.chat.application.service.ComplaintAssignmentSyncService.SyncResult;
import com.nexus.notification.domain.exception.NotificationErrorCode;
import com.nexus.notification.infrastructure.security.InternalTokenAuthenticationFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal-only revocation sync endpoint invoked by commerce-service after dispute admin changes.
 * Always reconciles from live Commerce snapshot regardless of request body hints.
 */
@RestController
@RequestMapping("/api/v1/internal/chat/disputes")
@Tag(name = "Internal Chat Dispute Sync", description = "Internal revocation sync for COMPLAINT chat participants")
public class InternalChatDisputeSyncController {

    private final ComplaintAssignmentSyncService syncService;
    private final String expectedInternalToken;

    @Autowired
    public InternalChatDisputeSyncController(
            ComplaintAssignmentSyncService syncService,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String expectedInternalToken,
            @Autowired(required = false) Environment environment
    ) {
        this.syncService = syncService;
        this.expectedInternalToken = expectedInternalToken;
        InternalTokenAuthenticationFilter.validateProdConfiguration(environment, expectedInternalToken);
    }

    public InternalChatDisputeSyncController(
            ComplaintAssignmentSyncService syncService,
            String expectedInternalToken
    ) {
        this(syncService, expectedInternalToken, null);
    }

    @PostMapping("/{disputeCode}/assignments/sync")
    @Operation(summary = "Reconcile COMPLAINT chat staff participants against authoritative Commerce assignments")
    public ResponseEntity<ApiResponse<SyncResult>> syncDisputeAssignments(
            @RequestHeader(value = InternalTokenAuthenticationFilter.INTERNAL_TOKEN_HEADER, required = false) String token,
            @PathVariable String disputeCode,
            @RequestBody(required = false) SyncHintRequest body
    ) {
        if (!InternalTokenAuthenticationFilter.isTokenValid(token, expectedInternalToken)) {
            throw new BusinessException(NotificationErrorCode.INVALID_INTERNAL_TOKEN);
        }
        Long reportedVersion = body != null ? body.assignmentVersion() : null;
        SyncResult result = syncService.syncDisputeAssignments(disputeCode, reportedVersion);
        return ResponseEntity.ok(ApiResponse.ok(result, MDC.get(TraceIdFilter.MDC_KEY)));
    }

    public record SyncHintRequest(Long assignmentVersion) {
    }
}
