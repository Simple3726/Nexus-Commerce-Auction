package com.nexus.commerce.application.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;

import java.util.Map;
import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ProductReviewSummaryResponse(
        UUID productId,
        double averageRating,
        long totalReviews,
        Map<Integer, Long> ratingDistribution
) {}
