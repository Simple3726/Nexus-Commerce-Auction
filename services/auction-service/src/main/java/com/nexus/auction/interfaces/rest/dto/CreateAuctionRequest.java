package com.nexus.auction.interfaces.rest.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.application.dto.InspectionCertificateDto;
import com.nexus.auction.domain.model.VisibilityType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record CreateAuctionRequest(
        @NotNull(message = "productId không được để trống")
        @JsonAlias({"productId", "product_id"})
        UUID productId,

        @NotNull(message = "skuId không được để trống")
        @JsonAlias({"skuId", "sku_id"})
        UUID skuId,

        @NotNull(message = "startingPrice không được để trống")
        @DecimalMin(value = "0.0", inclusive = true, message = "startingPrice phải >= 0")
        @JsonAlias({"startingPrice", "starting_price"})
        BigDecimal startingPrice,

        @NotNull(message = "bidIncrement không được để trống")
        @DecimalMin(value = "1000.0", inclusive = true, message = "bidIncrement phải >= 1000")
        @JsonAlias({"bidIncrement", "bid_increment"})
        BigDecimal bidIncrement,

        VisibilityType visibility,

        @NotNull(message = "startTime không được để trống")
        @JsonAlias({"startTime", "start_time"})
        Instant startTime,

        @NotNull(message = "endTime không được để trống")
        @JsonAlias({"endTime", "end_time"})
        Instant endTime,

        @JsonAlias({"productName", "product_name"})
        String productName,

        @JsonAlias({"imageUrl", "image_url"})
        String imageUrl,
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
     * Constructor 10 tham số tương thích ngược với các test hiện hữu.
     */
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
        this(productId, skuId, startingPrice, bidIncrement, visibility, startTime, endTime, productName, imageUrl, allowedBidderIds, null, null, false, null, null);
    }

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
            List<UUID> allowedBidderIds,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            Boolean depositRequired,
            BigDecimal depositAmount
    ) {
        this(productId, skuId, startingPrice, bidIncrement, visibility, startTime, endTime, productName, imageUrl, allowedBidderIds, buyNowPrice, reservePrice, depositRequired, depositAmount, null);
    }
}
