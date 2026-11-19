package com.nexus.auction.application.port.out;

import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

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

    default Page<Bid> findByAuctionIdPaged(UUID auctionId, Pageable pageable) {
        return Page.empty();
    }

    default Page<Bid> findByBidderIdPaged(UUID bidderId, BidStatus status, Pageable pageable) {
        return Page.empty();
    }

    default boolean existsByAuctionIdAndBidderId(UUID auctionId, UUID bidderId) {
        return false;
    }

    default long countDistinctBiddersByAuctionId(UUID auctionId) {
        return 0L;
    }
}
