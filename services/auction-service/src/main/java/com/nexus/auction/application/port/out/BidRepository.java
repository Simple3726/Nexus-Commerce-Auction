package com.nexus.auction.application.port.out;

import com.nexus.auction.domain.model.Bid;
import java.util.Optional;
import java.util.UUID;

public interface BidRepository {
    Bid save(Bid b);
    Optional<Bid> findByAuctionIdAndIdempotencyKey(UUID auctionId, String key);
}
