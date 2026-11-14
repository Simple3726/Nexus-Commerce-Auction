package com.nexus.auction.application.dto;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.AuctionDeposit;
import com.nexus.auction.domain.model.AuctionDepositStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AuctionDepositResponse(
        UUID id,
        UUID auctionId,
        UUID bidderId,
        BigDecimal amount,
        AuctionDepositStatus status,
        UUID walletTxId,
        Instant createdAt
) {
    public static AuctionDepositResponse fromDomain(AuctionDeposit d) {
        if (d == null) return null;
        return new AuctionDepositResponse(
                d.getId(),
                d.getAuctionId(),
                d.getBidderId(),
                d.getAmount(),
                d.getStatus(),
                d.getWalletTxId(),
                d.getCreatedAt()
        );
    }
}
