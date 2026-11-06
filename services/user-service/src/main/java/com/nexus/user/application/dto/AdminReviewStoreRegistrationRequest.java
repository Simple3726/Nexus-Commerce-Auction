package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = true)
public record AdminReviewStoreRegistrationRequest(
        @JsonProperty("reason")
        @JsonAlias({"reason", "rejectionReason", "rejection_reason", "note"})
        @Size(max = 500, message = "Rejection reason must not exceed 500 characters")
        String reason
) {}

