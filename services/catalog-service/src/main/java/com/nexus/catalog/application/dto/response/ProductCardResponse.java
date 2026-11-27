package com.nexus.catalog.application.dto.response;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Public product summary card returned by catalog listing and search endpoints.
 *
 * <p>Canonical JSON fields follow camelCase (consistent with {@link PublicProductDetailResponse},
 * {@link AutocompleteResponse.AutocompleteProductResponse}, and {@link CategoryProductResponse}).
 * Deprecated {@code snake_case} aliases are emitted alongside canonical fields for backward
 * compatibility with existing web clients.</p>
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
@JsonIgnoreProperties(ignoreUnknown = true)
public record ProductCardResponse(
    UUID id,
    String name,
    String description,
    @JsonProperty("displayPrice") @JsonAlias("display_price") BigDecimal displayPrice,
    String currency,
    ProductCondition condition,
    ProductStatus status,
    @JsonProperty("isAuctionEnabled") @JsonAlias("is_auction_enabled") boolean isAuctionEnabled,
    String thumbnail,
    CategoryBriefResponse category,
    @JsonProperty("sellerId") @JsonAlias("seller_id") UUID sellerId,
    @JsonProperty("variantCount") @JsonAlias("variant_count") int variantCount,
    @JsonProperty("defaultVariantId") @JsonAlias("default_variant_id") UUID defaultVariantId,
    @JsonProperty("originalPrice") @JsonAlias("original_price") BigDecimal originalPrice,
    Double rating,
    @JsonProperty("reviewCount") @JsonAlias("review_count") Integer reviewCount,
    Object seller,
    Object availability
) {
    /** @deprecated Legacy snake_case alias preserved for backward compatibility; use {@code displayPrice}. */
    @Deprecated
    @JsonProperty("display_price")
    public BigDecimal legacyDisplayPrice() {
        return displayPrice;
    }

    /** @deprecated Legacy snake_case alias preserved for backward compatibility; use {@code isAuctionEnabled}. */
    @Deprecated
    @JsonProperty("is_auction_enabled")
    public boolean legacyIsAuctionEnabled() {
        return isAuctionEnabled;
    }

    /** @deprecated Legacy snake_case alias preserved for backward compatibility; use {@code sellerId}. */
    @Deprecated
    @JsonProperty("seller_id")
    public UUID legacySellerId() {
        return sellerId;
    }

    /** @deprecated Legacy snake_case alias preserved for backward compatibility; use {@code variantCount}. */
    @Deprecated
    @JsonProperty("variant_count")
    public int legacyVariantCount() {
        return variantCount;
    }

    /** @deprecated Legacy snake_case alias preserved for backward compatibility; use {@code defaultVariantId}. */
    @Deprecated
    @JsonProperty("default_variant_id")
    public UUID legacyDefaultVariantId() {
        return defaultVariantId;
    }

    /** @deprecated Legacy snake_case alias preserved for backward compatibility; use {@code originalPrice}. */
    @Deprecated
    @JsonProperty("original_price")
    public BigDecimal legacyOriginalPrice() {
        return originalPrice;
    }

    /** @deprecated Legacy snake_case alias preserved for backward compatibility; use {@code reviewCount}. */
    @Deprecated
    @JsonProperty("review_count")
    public Integer legacyReviewCount() {
        return reviewCount;
    }
}
