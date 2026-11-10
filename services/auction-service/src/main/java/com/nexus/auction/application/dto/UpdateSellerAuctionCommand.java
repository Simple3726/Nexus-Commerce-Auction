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
        Collection<UUID> allowedBidderIds
) {}
