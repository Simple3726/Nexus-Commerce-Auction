package com.nexus.auction.application.port.out;

import java.math.BigDecimal;
import java.util.UUID;

public interface WalletEscrowPort {

    UUID holdDeposit(UUID userId, BigDecimal amount, UUID auctionId, String description);

    void releaseDeposit(UUID userId, BigDecimal amount, UUID auctionId, String description);

    void forfeitDeposit(UUID winnerId, UUID sellerId, BigDecimal amount, UUID auctionId);

    default UUID holdDeposit(UUID userId, BigDecimal amount, String referenceId, UUID auctionId, String description) {
        return holdDeposit(userId, amount, auctionId, description);
    }

    default void releaseDeposit(UUID userId, BigDecimal amount, String referenceId, UUID auctionId, String description) {
        releaseDeposit(userId, amount, auctionId, description);
    }

    default void settleDeposit(UUID userId, BigDecimal amount, String referenceId, UUID auctionId, String description) {
        // Settled via RestWalletEscrowAdapter when auction deposit offsets final payment
    }

    default void forfeitDeposit(UUID winnerId, UUID sellerId, BigDecimal amount, String referenceId, UUID auctionId) {
        forfeitDeposit(winnerId, sellerId, amount, auctionId);
    }
}
