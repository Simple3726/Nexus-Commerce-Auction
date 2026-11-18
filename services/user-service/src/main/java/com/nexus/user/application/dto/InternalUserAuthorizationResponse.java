package com.nexus.user.application.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Minimal authoritative authorization snapshot exposed strictly on internal X-Internal-Token APIs.
 * Excludes password hashes, refresh tokens, session secrets, and personal PII.
 */
public record InternalUserAuthorizationResponse(
        UUID userId,
        String role,
        String status,
        boolean active,
        boolean deleted,
        boolean eligibleAdmin,
        List<String> permissions,
        Instant evaluatedAt
) {
    public InternalUserAuthorizationResponse {
        permissions = permissions != null ? List.copyOf(permissions) : List.of();
    }
}
