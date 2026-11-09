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
        Collection<UUID> allowedBidderIds
) {}
