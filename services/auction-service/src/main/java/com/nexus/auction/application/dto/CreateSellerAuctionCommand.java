package com.nexus.auction.application.dto;

import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.UUID;

public record CreateSellerAuctionCommand(
        UUID productId,
        UUID skuId,
        BigDecimal startingPrice,
        BigDecimal bidIncrement,
        VisibilityType visibility,
        Instant startTime,
        Instant endTime,
        String productName,
        String imageUrl,
        Collection<UUID> allowedBidderIds,
        BigDecimal buyNowPrice,
        BigDecimal reservePrice,
        Boolean depositRequired,
        BigDecimal depositAmount,
        InspectionCertificateDto inspectionCertificate
) {
    /**
     * Constructor 10 tham số tương thích ngược với các test hiện hữu.
     */
    public CreateSellerAuctionCommand(
            UUID productId,
            UUID skuId,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            String productName,
            String imageUrl,
            Collection<UUID> allowedBidderIds
    ) {
        this(productId, skuId, startingPrice, bidIncrement, visibility, startTime, endTime, productName, imageUrl, allowedBidderIds, null, null, false, null, null);
    }

    /**
     * Constructor 11 tham số tương thích ngược với các test chứng chỉ kiểm định.
     */
    public CreateSellerAuctionCommand(
            UUID productId,
            UUID skuId,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            String productName,
            String imageUrl,
            Collection<UUID> allowedBidderIds,
            InspectionCertificateDto inspectionCertificate
    ) {
        this(productId, skuId, startingPrice, bidIncrement, visibility, startTime, endTime, productName, imageUrl, allowedBidderIds, null, null, false, null, inspectionCertificate);
    }

    /**
     * Constructor 14 tham số tương thích ngược với các test optional settings.
     */
    public CreateSellerAuctionCommand(
            UUID productId,
            UUID skuId,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            String productName,
            String imageUrl,
            Collection<UUID> allowedBidderIds,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            Boolean depositRequired,
            BigDecimal depositAmount
    ) {
        this(productId, skuId, startingPrice, bidIncrement, visibility, startTime, endTime, productName, imageUrl, allowedBidderIds, buyNowPrice, reservePrice, depositRequired, depositAmount, null);
    }
}
