package com.nexus.user.application.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.UUID;

public record SellerStoreResponse(
        @JsonProperty("seller") SellerDto seller,
        @JsonProperty("store") StoreDto store
) {
    public record SellerDto(
            @JsonProperty("id") UUID id,
            @JsonProperty("name") String name,
            @JsonProperty("avatar") String avatar
    ) {}

    public record StoreDto(
            @JsonProperty("id") UUID id,
            @JsonProperty("name") String name,
            @JsonProperty("averageRating") Double averageRating,
            @JsonProperty("totalReviews") Long totalReviews
    ) {}
}

