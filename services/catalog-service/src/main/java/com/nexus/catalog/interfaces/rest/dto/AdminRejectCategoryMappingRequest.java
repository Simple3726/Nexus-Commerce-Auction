package com.nexus.catalog.interfaces.rest.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Request payload for rejecting a category mapping request (F36).
 * Rejection reason is mandatory.
 */
public record AdminRejectCategoryMappingRequest(
        @NotBlank(message = "Review reason is required for rejection")
        String reason
) {
}
