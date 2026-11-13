package com.nexus.auction.interfaces.rest.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.VisibilityType;
import jakarta.validation.constraints.DecimalMin;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record UpdateAuctionRequest(
        @DecimalMin(value = "0.0", inclusive = true, message = "startingPrice phải >= 0")
        BigDecimal startingPrice,

        @DecimalMin(value = "1000.0", inclusive = true, message = "bidIncrement phải >= 1000")
        BigDecimal bidIncrement,

        Instant startTime,
        Instant endTime,
        VisibilityType visibility,
        List<UUID> allowedBidderIds,

        BigDecimal buyNowPrice,
        BigDecimal reservePrice,
        Boolean depositRequired,
        BigDecimal depositAmount
) {
    public UpdateAuctionRequest(
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            Instant startTime,
            Instant endTime,
            VisibilityType visibility,
            List<UUID> allowedBidderIds
    ) {
        this(startingPrice, bidIncrement, startTime, endTime, visibility, allowedBidderIds, null, null, null, null);
    }
}
