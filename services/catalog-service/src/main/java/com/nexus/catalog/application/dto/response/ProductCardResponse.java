package com.nexus.catalog.application.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;

import java.math.BigDecimal;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record ProductCardResponse(
    UUID id,
    String name,
    String description,
    @JsonProperty("display_price") BigDecimal displayPrice,
    String currency,
    ProductCondition condition,
    ProductStatus status,
    @JsonProperty("is_auction_enabled") boolean isAuctionEnabled,
    String thumbnail,
    CategoryBriefResponse category,
    @JsonProperty("seller_id") UUID sellerId,
    @JsonProperty("variant_count") int variantCount,
    @JsonProperty("default_variant_id") UUID defaultVariantId,
    @JsonProperty("original_price") BigDecimal originalPrice,
    Double rating,
    @JsonProperty("review_count") Integer reviewCount,
    Object seller,
    Object availability
) {}
