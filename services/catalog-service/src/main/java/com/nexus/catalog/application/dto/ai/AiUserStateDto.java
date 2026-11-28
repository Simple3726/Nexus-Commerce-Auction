package com.nexus.catalog.application.dto.ai;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * DTO representing an authenticated user's persisted AI Assistant sessions,
 * data-sharing policy consent, and shopping interest profile in PostgreSQL.
 */
public record AiUserStateDto(
        boolean policyAccepted,
        String policyVersion,
        Instant policyAcceptedAt,
        UserInterestProfileDto interestProfile,
        List<SavedAiSessionDto> savedSessions
) {
    public record UserInterestProfileDto(
            String topDomain,
            String topDomainLabel,
            String topQueryKeyword,
            Map<String, Integer> domainScores,
            Map<String, Integer> keywordCounts,
            List<String> preferredBrands,
            BigDecimal lastMaxPrice
    ) {
    }

    public record SavedAiSessionDto(
            String id,
            String title,
            String preview,
            Instant updatedAt,
            Object messages,
            AiShoppingAssistantRequest.RequirementStateDto requirementState
    ) {
    }

    public record SyncAiUserStateRequest(
            Boolean policyAccepted,
            String policyVersion,
            String searchKeyword,
            String productType,
            String brand,
            BigDecimal maxPrice,
            Integer interestWeight,
            SavedAiSessionDto sessionToSave
    ) {
    }
}
