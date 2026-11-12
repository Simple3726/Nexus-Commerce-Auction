package com.nexus.catalog.application.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.UUID;

public record ProductSellerResponse(
        @JsonProperty("seller") SellerSummary seller,
        @JsonProperty("store") StoreSummary store
) {
    public record SellerSummary(
            @JsonProperty("id") UUID id,
            @JsonProperty("name") String name,
            @JsonProperty("avatar") String avatar
    ) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record StoreSummary(
            @JsonProperty("id") UUID id,
            @JsonProperty("name") String name,
            @JsonProperty("totalProducts") Long totalProducts,
            @JsonProperty("rating") RatingSummary rating,
            @JsonProperty("responseRate") Integer responseRate,
            @JsonProperty("responseTime") String responseTime
    ) {}

    public record RatingSummary(
            @JsonProperty("averageRating") Double averageRating,
            @JsonProperty("totalReviews") Long totalReviews
    ) {}
}
