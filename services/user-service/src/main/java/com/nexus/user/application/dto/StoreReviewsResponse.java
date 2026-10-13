package com.nexus.user.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.util.List;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record StoreReviewsResponse(
        ReputationSummary reputationSummary,
        List<ReviewItem> items,
        StorePagination pagination
) {
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record ReputationSummary(
            OverallRating overallRating
    ) {}

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record OverallRating(
            double score,
            long totalReviews,
            double positiveRatePercentage
    ) {}

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record ReviewItem(
            UUID id,
            int rating,
            String transactionType,
            String comment
    ) {}

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record StorePagination(
            int currentPage,
            int pageSize,
            long totalItems
    ) {}
}
