package com.nexus.auction.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import java.math.BigDecimal;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record SellerDashboardDto(
        long totalAuctions,
        long scheduledCount,
        long activeCount,
        long settledCount,
        long completedCount,
        long cancelledCount,
        long unpaidCount,
        long failedCount,
        long totalBids,
        BigDecimal completedRevenue,
        BigDecimal activeProjectedValue
) {}
