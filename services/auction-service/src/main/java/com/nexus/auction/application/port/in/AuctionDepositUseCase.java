package com.nexus.auction.application.port.in;

import com.nexus.auction.application.dto.AuctionDepositResponse;
import java.math.BigDecimal;
import java.util.UUID;

public interface AuctionDepositUseCase {

    AuctionDepositResponse placeDeposit(UUID bidderId, UUID auctionId);

    AuctionDepositResponse getMyDeposit(UUID bidderId, UUID auctionId);

    void releaseNonWinnerDeposits(UUID auctionId, UUID winnerId);

    void forfeitDepositToSeller(UUID auctionId, UUID winnerId, UUID sellerId, BigDecimal depositAmount);

    void releaseAllDeposits(UUID auctionId);

    void releaseWinnerDepositOnPayment(UUID auctionId, UUID winnerId);

    default void settleWinnerDepositOnPayment(UUID auctionId, UUID winnerId) {}

    default void markWinnerDepositSettled(UUID auctionId, UUID winnerId) {}

    default void rollbackDepositOnFailedBid(UUID auctionId, UUID bidderId) {}
}
