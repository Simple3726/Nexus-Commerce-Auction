package com.nexus.auction.interfaces.rest.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.application.dto.InspectionCertificateDto;
import com.nexus.auction.domain.model.VisibilityType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record UpdateAuctionRequest(
        @DecimalMin(value = "0.0", inclusive = true, message = "startingPrice phải >= 0")
        @JsonAlias({"startingPrice", "starting_price"})
        BigDecimal startingPrice,

        @DecimalMin(value = "1000.0", inclusive = true, message = "bidIncrement phải >= 1000")
        @JsonAlias({"bidIncrement", "bid_increment"})
        BigDecimal bidIncrement,

        @JsonAlias({"startTime", "start_time"})
        Instant startTime,

        @JsonAlias({"endTime", "end_time"})
        Instant endTime,

        VisibilityType visibility,
        @JsonAlias({"allowedBidderIds", "allowed_bidder_ids"})
        List<UUID> allowedBidderIds,

        @JsonAlias({"buyNowPrice", "buy_now_price"})
        BigDecimal buyNowPrice,

        @JsonAlias({"reservePrice", "reserve_price"})
        BigDecimal reservePrice,

        @JsonAlias({"depositRequired", "deposit_required"})
        Boolean depositRequired,

        @JsonAlias({"depositAmount", "deposit_amount"})
        BigDecimal depositAmount,

        @Valid
        @JsonAlias({"inspectionCertificate", "inspection_certificate", "certificate"})
        InspectionCertificateDto inspectionCertificate
) {
    /**
     * Constructor 6 tham số tương thích ngược với các test hiện hữu.
     */
    public UpdateAuctionRequest(
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            Instant startTime,
            Instant endTime,
            VisibilityType visibility,
            List<UUID> allowedBidderIds
    ) {
        this(startingPrice, bidIncrement, startTime, endTime, visibility, allowedBidderIds, null, null, null, null, null);
    }

    public UpdateAuctionRequest(
            BigDecimal startingPrice,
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
        this(startingPrice, bidIncrement, startTime, endTime, visibility, allowedBidderIds, buyNowPrice, reservePrice, depositRequired, depositAmount, null);
    }
}
