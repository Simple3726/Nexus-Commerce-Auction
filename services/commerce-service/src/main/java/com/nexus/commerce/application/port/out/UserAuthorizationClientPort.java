package com.nexus.commerce.application.port.out;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Outbound port querying user-service internal authorization snapshot (zero local permission cache).
 */
public interface UserAuthorizationClientPort {

    Optional<UserAuthorizationSnapshot> getUserAuthorization(UUID userId);

    record UserAuthorizationSnapshot(
            UUID userId,
            String role,
            String status,
            boolean active,
            boolean deleted,
            boolean eligibleAdmin,
            List<String> permissions,
            Instant evaluatedAt
    ) {
        public static final String PERMISSION_DISPUTE_ASSIGN = "DISPUTE_ASSIGN";
        public static final Set<String> KNOWN_ROLES = Set.of("BUYER", "SELLER", "ADMIN");
        public static final Set<String> KNOWN_STATUSES = Set.of(
                "ACTIVE", "SUSPENDED", "LOCKED", "BLOCKED", "INACTIVE", "DELETED"
        );

        public UserAuthorizationSnapshot {
            permissions = permissions != null ? List.copyOf(permissions) : List.of();
        }

        public boolean isEligibleActiveAdmin() {
            return !deleted
                    && active
                    && eligibleAdmin
                    && "ADMIN".equals(role)
                    && "ACTIVE".equals(status);
        }

        public boolean hasEffectiveDisputeAssign() {
            return isEligibleActiveAdmin() && permissions.contains(PERMISSION_DISPUTE_ASSIGN);
        }
    }
}
