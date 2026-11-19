package com.nexus.auction.application.port.out;

import com.nexus.auction.domain.model.AuctionDeposit;
import com.nexus.auction.domain.model.AuctionDepositStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AuctionDepositRepository {

    AuctionDeposit save(AuctionDeposit deposit);

    Optional<AuctionDeposit> findByAuctionIdAndBidderId(UUID auctionId, UUID bidderId);

    List<AuctionDeposit> findByAuctionId(UUID auctionId);

    List<AuctionDeposit> findByAuctionIdAndStatus(UUID auctionId, AuctionDepositStatus status);

    default List<AuctionDeposit> findByBidderIdAndStatus(UUID bidderId, AuctionDepositStatus status) {
        return List.of();
    }

    boolean hasHeldDeposit(UUID auctionId, UUID bidderId);

    default void deleteById(UUID depositId) {
        // Implemented by persistence adapter
    }
}
