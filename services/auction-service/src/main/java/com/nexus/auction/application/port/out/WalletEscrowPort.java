package com.nexus.auction.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public interface WalletEscrowPort {

    UUID holdDeposit(UUID userId, BigDecimal amount, UUID auctionId, String description);

    void releaseDeposit(UUID userId, BigDecimal amount, UUID auctionId, String description);

    void forfeitDeposit(UUID winnerId, UUID sellerId, BigDecimal amount, UUID auctionId);
}
