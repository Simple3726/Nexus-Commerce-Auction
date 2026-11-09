package com.nexus.auction.application.port.out;

import com.nexus.auction.domain.model.Auction;
import java.util.Collection;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface AuctionRepository {

    Optional<Auction> findById(UUID id);

    Auction save(Auction a);

    default boolean existsOpenAuctionBySkuId(UUID skuId) {
        return false;
    }

    default boolean existsOpenAuctionByProductId(UUID productId) {
        return false;
    }

    default long countOpenAuctionsBySellerId(UUID sellerId) {
        return 0L;
    }

    default boolean isAllowedBidder(UUID auctionId, UUID userId) {
        return false;
    }

    default Set<UUID> findAllowedBidderIds(UUID auctionId) {
        return Set.of();
    }

    default void replaceAllowedBidders(UUID auctionId, Collection<UUID> userIds) {
    }
}
