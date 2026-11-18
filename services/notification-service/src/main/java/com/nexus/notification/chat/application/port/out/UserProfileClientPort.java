package com.nexus.notification.chat.application.port.out;

import java.util.Optional;
import java.util.UUID;

/**
 * Outbound port to verify user existence and resolve participant display metadata
 * strictly from authoritative user-service responses (never trusting client claims).
 */
public interface UserProfileClientPort {

    Optional<UserProfileSnapshot> getUserProfile(UUID userId);

    /**
     * Authoritative user summary distinguishing systemRole (BUYER/SELLER/ADMIN)
     * from Chat conversation participant roles (BUYER/SELLER/ADMIN/MODERATOR).
     * {@code accountStatus} and {@code accountActive} are null when the peer endpoint omits them.
     */
    record UserProfileSnapshot(
            UUID userId,
            String displayName,
            String storeName,
            String avatarUrl,
            String systemRole,
            String accountStatus,
            Boolean accountActive
    ) {
        public UserProfileSnapshot(
                UUID userId,
                String displayName,
                String storeName,
                String avatarUrl,
                String systemRole
        ) {
            this(userId, displayName, storeName, avatarUrl, systemRole, null, null);
        }

        public boolean isSellerSystemRole() {
            return "SELLER".equalsIgnoreCase(systemRole);
        }

        public boolean isAdminSystemRole() {
            return "ADMIN".equalsIgnoreCase(systemRole);
        }

        public boolean isExplicitlyInactive() {
            if (Boolean.FALSE.equals(accountActive)) {
                return true;
            }
            return accountStatus != null && !"ACTIVE".equalsIgnoreCase(accountStatus.trim());
        }
    }
}
