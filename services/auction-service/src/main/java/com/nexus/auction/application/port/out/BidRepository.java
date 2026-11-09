package com.nexus.auction.application.port.out;

import com.nexus.auction.domain.model.Bid;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BidRepository {

    Bid save(Bid b);

    Optional<Bid> findByAuctionIdAndIdempotencyKey(UUID auctionId, String key);

    default Optional<Bid> findByAuctionIdAndBidderIdAndIdempotencyKey(UUID auctionId, UUID bidderId, String key) {
        return findByAuctionIdAndIdempotencyKey(auctionId, key);
    }

    default List<Bid> findByAuctionIdOrderByAmountDesc(UUID auctionId) {
        return List.of();
    }

    default int markPreviousWinningBidsAsOutbid(UUID auctionId) {
        return 0;
    }
}
