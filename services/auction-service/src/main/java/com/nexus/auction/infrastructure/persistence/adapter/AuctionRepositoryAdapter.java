package com.nexus.auction.infrastructure.persistence.adapter;

import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class AuctionRepositoryAdapter implements AuctionRepository {
    private final AuctionJpaRepository jpa;

    public AuctionRepositoryAdapter(AuctionJpaRepository jpa) { this.jpa = jpa; }

    @Override
    public Optional<Auction> findById(UUID id) { return jpa.findById(id).map(this::toDomain); }

    @Override
    public Auction save(Auction a) {
        var saved = jpa.saveAndFlush(new AuctionEntity(a.getId(), a.getSellerId(), a.getStatus(), a.getStartingPrice(),
                a.getBidIncrement(), a.getCurrentPrice(), a.getHighestBidderId(), a.getStartTime(), a.getEndTime(),
                a.getVersion()));
        return toDomain(saved);
    }

    private Auction toDomain(AuctionEntity e) {
        return new Auction(e.getId(), e.getSellerId(), e.getStatus(), e.getStartingPrice(), e.getBidIncrement(),
                e.getCurrentPrice(), e.getHighestBidderId(), e.getStartTime(), e.getEndTime(), e.getVersion());
    }
}
