package com.nexus.auction.interfaces.rest.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.VisibilityType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateAuctionRequest(
        @NotNull(message = "productId không được để trống")
        UUID productId,

        @NotNull(message = "skuId không được để trống")
        UUID skuId,

        @NotNull(message = "startingPrice không được để trống")
        @DecimalMin(value = "0.0", inclusive = true, message = "startingPrice phải >= 0")
        BigDecimal startingPrice,

        @NotNull(message = "bidIncrement không được để trống")
        @DecimalMin(value = "1000.0", inclusive = true, message = "bidIncrement phải >= 1000")
        BigDecimal bidIncrement,

        VisibilityType visibility,

        @NotNull(message = "startTime không được để trống")
        Instant startTime,

        @NotNull(message = "endTime không được để trống")
        Instant endTime,

        String productName,
        String imageUrl,
        List<UUID> allowedBidderIds,

        BigDecimal buyNowPrice,
        BigDecimal reservePrice,
        Boolean depositRequired,
        BigDecimal depositAmount
) {
    public CreateAuctionRequest(
            UUID productId,
            UUID skuId,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            String productName,
            String imageUrl,
            List<UUID> allowedBidderIds
    ) {
        this(productId, skuId, startingPrice, bidIncrement, visibility, startTime, endTime, productName, imageUrl, allowedBidderIds, null, null, false, null);
    }
}
