package com.nexus.commerce.application.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

/**
 * Request DTO for assigning an eligible active ADMIN to handle a dispute.
 * Never accepts caller identity, caller permissions, or target role assertions.
 */
public record AssignDisputeAdminRequest(
        @NotNull(message = "adminId is required")
        UUID adminId,

        @Size(max = 20, message = "assignmentRole must not exceed 20 characters")
        String assignmentRole,

        @Size(max = 255, message = "reason must not exceed 255 characters")
        String reason
) {
}
