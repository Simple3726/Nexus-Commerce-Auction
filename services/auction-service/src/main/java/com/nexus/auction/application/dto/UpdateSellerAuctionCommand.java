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
        this(startingPrice, bidIncrement, startTime, endTime, visibility, allowedBidderIds, null);
    }
}
