package com.nexus.user.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record AdminReviewSellerRegistrationRequest(
        @NotBlank(message = "Action must not be blank")
        @Pattern(regexp = "^(APPROVED|REJECTED)$", message = "Action must be APPROVED or REJECTED")
        String action,

        String rejectionReason,

        String adminNote
) {}

