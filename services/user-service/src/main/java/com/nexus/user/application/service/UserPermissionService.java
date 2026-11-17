package com.nexus.user.application.service;

import com.nexus.user.application.dto.InternalUserAuthorizationResponse;
import com.nexus.user.application.dto.UserPermissionRecordResponse;
import com.nexus.user.application.dto.UserPermissionStatusResponse;

import java.util.UUID;

/**
 * Single Source of Truth service for D10 per-user ADMIN permissions (DISPUTE_ASSIGN, USER_PERMISSION_MANAGE).
 */
public interface UserPermissionService {

    UserPermissionStatusResponse getDisputeAssignStatus(UUID callerId, UUID targetUserId);

    UserPermissionRecordResponse grantDisputeAssign(UUID callerId, UUID targetUserId, String reason);

    UserPermissionRecordResponse revokeDisputeAssign(UUID callerId, UUID targetUserId, String reason);

    int revokeAllActivePermissions(UUID actorId, UUID targetUserId, String reason, String triggerAction);

    InternalUserAuthorizationResponse getInternalAuthorizationSnapshot(UUID userId);

    BootstrapStatus verifyBootstrapGovernanceState();

    record BootstrapStatus(
            UUID rootAdminId,
            boolean rootAdminEligible,
            boolean bootstrapManagePermissionActive,
            String detail
    ) {
    }
}
