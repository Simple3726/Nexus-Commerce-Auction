package com.nexus.auction.application.port.out;

import com.nexus.auction.domain.model.Auction;
import java.util.Optional;
import java.util.UUID;

public interface AuctionRepository {
    Optional<Auction> findById(UUID id);
    Auction save(Auction a);
}
