package com.nexus.user.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record AdminReviewPayoutRequest(
        @NotBlank(message = "Action must not be blank")
        @Pattern(regexp = "^(COMPLETED|REJECTED)$", message = "Action must be COMPLETED or REJECTED")
        String action,

        String providerPayoutRef,
        String note,
        String rejectionReason
) {}

