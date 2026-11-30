package com.nexus.user.application.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record AuctionIncidentRequest(
        @NotNull UUID requestId,
        @NotNull Type type,
        @NotNull Priority priority,
        @NotBlank @Size(max = 250) String subject,
        @NotBlank @Size(max = 5000) String description
) {
    public enum Type { BIDDING, PAYMENT, SECURITY, OTHER }
    public enum Priority { LOW, MEDIUM, HIGH, CRITICAL }
}
