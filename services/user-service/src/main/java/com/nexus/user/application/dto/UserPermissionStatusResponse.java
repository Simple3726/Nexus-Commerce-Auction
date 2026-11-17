package com.nexus.user.application.dto;

import java.util.List;
import java.util.UUID;

public record UserPermissionStatusResponse(
        UUID userId,
        String permissionCode,
        String role,
        String accountStatus,
        boolean accountActive,
        boolean accountDeleted,
        boolean effective,
        UserPermissionRecordResponse activeGrant,
        List<UserPermissionRecordResponse> history
) {
    public UserPermissionStatusResponse {
        history = history != null ? List.copyOf(history) : List.of();
    }
}
