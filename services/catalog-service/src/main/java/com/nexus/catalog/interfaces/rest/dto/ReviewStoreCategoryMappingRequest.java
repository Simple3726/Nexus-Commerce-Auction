package com.nexus.catalog.interfaces.rest.dto;

import jakarta.validation.constraints.NotBlank;

/** Request contract for an ADMIN's terminal mapping review. */
public record ReviewStoreCategoryMappingRequest(
        @NotBlank(message = "decision is required")
        String decision,
        @NotBlank(message = "reason is required")
        String reason
) {
}
