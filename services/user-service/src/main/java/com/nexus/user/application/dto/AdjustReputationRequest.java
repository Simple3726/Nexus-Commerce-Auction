package com.nexus.user.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AdjustReputationRequest(
        @NotNull(message = "Delta score is required")
        Integer deltaScore,

        @NotBlank(message = "Reason is required")
        String reason
) {}
