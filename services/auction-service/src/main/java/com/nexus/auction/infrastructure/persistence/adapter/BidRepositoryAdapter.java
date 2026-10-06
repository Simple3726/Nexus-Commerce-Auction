package com.nexus.auction.infrastructure.persistence.adapter;

import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.infrastructure.persistence.entity.BidEntity;
import com.nexus.auction.infrastructure.persistence.repository.BidJpaRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class BidRepositoryAdapter implements BidRepository {
    private final BidJpaRepository jpa;

    public BidRepositoryAdapter(BidJpaRepository jpa) { this.jpa = jpa; }

    @Override
    public Bid save(Bid b) {
        jpa.save(new BidEntity(b.id(), b.auctionId(), b.bidderId(), b.amount(), b.idempotencyKey(), b.placedAt()));
        return b;
    }

    @Override
    public Optional<Bid> findByAuctionIdAndIdempotencyKey(UUID auctionId, String key) {
        return jpa.findByAuctionIdAndIdempotencyKey(auctionId, key)
                .map(e -> new Bid(e.getId(), e.getAuctionId(), e.getBidderId(), e.getAmount(), e.getIdempotencyKey(), e.getPlacedAt()));
    }
}
