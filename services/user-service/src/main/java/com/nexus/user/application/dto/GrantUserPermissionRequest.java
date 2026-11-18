package com.nexus.user.application.dto;

import jakarta.validation.constraints.Size;

/**
 * Request body for granting DISPUTE_ASSIGN to an eligible active ADMIN.
 * Never accepts caller identity, target user ID, or arbitrary permission codes from client input.
 */
public record GrantUserPermissionRequest(
        @Size(max = 255, message = "Reason must not exceed 255 characters")
        String reason
) {
}
