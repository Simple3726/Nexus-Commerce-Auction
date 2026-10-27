package com.nexus.catalog.interfaces.rest.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;

/** Request contract for an ADMIN's terminal mapping review. */
public record ReviewStoreCategoryMappingRequest(
        @NotBlank(message = "decision is required")
        String decision,
        String reason
) {
    @JsonIgnore
    @AssertTrue(message = "reason is required when decision is REJECT")
    public boolean isReasonValidForDecision() {
        if (decision == null) {
            return true;
        }
        if ("REJECT".equalsIgnoreCase(decision.trim())) {
            return reason != null && !reason.trim().isEmpty();
        }
        return true;
    }
}

