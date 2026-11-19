package com.nexus.user.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * Framework-free domain representation of a user-level permission grant.
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserPermission {

    private UUID id;
    private UUID userId;
    private UserPermissionCode permissionCode;
    private UserPermissionStatus status;
    private UserPermissionGrantSource grantSource;
    private UUID grantedBy;
    private Instant grantedAt;
    private String grantReason;
    private UUID revokedBy;
    private Instant revokedAt;
    private String revokeReason;
    private long version;

    public boolean isActiveGrant() {
        return status == UserPermissionStatus.ACTIVE;
    }
}
