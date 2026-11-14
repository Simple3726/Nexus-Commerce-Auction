package com.nexus.auction.application.dto;

import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.UUID;

public record UpdateSellerAuctionCommand(
        BigDecimal startingPrice,
        BigDecimal bidIncrement,
        Instant startTime,
        Instant endTime,
        VisibilityType visibility,
        Collection<UUID> allowedBidderIds,
        BigDecimal buyNowPrice,
        BigDecimal reservePrice,
        Boolean depositRequired,
        BigDecimal depositAmount,
        InspectionCertificateDto inspectionCertificate
) {
    /**
     * Constructor 6 tham số tương thích ngược với các test hiện hữu.
     */
    public UpdateSellerAuctionCommand(
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            Instant startTime,
            Instant endTime,
            VisibilityType visibility,
            Collection<UUID> allowedBidderIds
    ) {
        this(startingPrice, bidIncrement, startTime, endTime, visibility, allowedBidderIds, null, null, null, null, null);
    }

    /**
     * Constructor 7 tham số tương thích ngược với các test chứng chỉ kiểm định.
     */
    public UpdateSellerAuctionCommand(
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            Instant startTime,
            Instant endTime,
            VisibilityType visibility,
            Collection<UUID> allowedBidderIds,
            InspectionCertificateDto inspectionCertificate
    ) {
        this(startingPrice, bidIncrement, startTime, endTime, visibility, allowedBidderIds, null, null, null, null, inspectionCertificate);
    }

    /**
     * Constructor 10 tham số tương thích ngược với các test optional settings.
     */
    public UpdateSellerAuctionCommand(
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            Instant startTime,
            Instant endTime,
            VisibilityType visibility,
            Collection<UUID> allowedBidderIds,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            Boolean depositRequired,
            BigDecimal depositAmount
    ) {
        this(startingPrice, bidIncrement, startTime, endTime, visibility, allowedBidderIds, buyNowPrice, reservePrice, depositRequired, depositAmount, null);
    }
}
