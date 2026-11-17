package com.nexus.auction.infrastructure.persistence.adapter;

import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.infrastructure.persistence.entity.BidEntity;
import com.nexus.auction.infrastructure.persistence.repository.BidJpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;

@Component
public class BidRepositoryAdapter implements BidRepository {

    private final BidJpaRepository jpa;

    public BidRepositoryAdapter(BidJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Bid save(Bid b) {
        BidEntity entity = toEntity(b);
        BidEntity saved = jpa.save(entity);
        return saved != null ? toDomain(saved) : b;
    }

    @Override
    public Optional<Bid> findByAuctionIdAndIdempotencyKey(UUID auctionId, String key) {
        return jpa.findByAuctionIdAndIdempotencyKey(auctionId, key)
                .map(this::toDomain);
    }

    @Override
    public Optional<Bid> findByAuctionIdAndBidderIdAndIdempotencyKey(UUID auctionId, UUID bidderId, String key) {
        Optional<BidEntity> byBidder = jpa.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, key);
        if (byBidder.isPresent()) {
            return byBidder.map(this::toDomain);
        }
        return findByAuctionIdAndIdempotencyKey(auctionId, key);
    }

    @Override
    public List<Bid> findByAuctionIdOrderByAmountDesc(UUID auctionId) {
        List<BidEntity> entities = jpa.findByAuctionIdOrderByAmountDescPlacedAtAsc(auctionId);
        if (entities == null || entities.isEmpty()) {
            return List.of();
        }
        return entities.stream().map(this::toDomain).toList();
    }

    @Override
    public int markPreviousWinningBidsAsOutbid(UUID auctionId) {
        int updatedWinning = jpa.updateStatusByAuctionId(auctionId, BidStatus.WINNING, BidStatus.OUTBID);
        int updatedAccepted = jpa.updateStatusByAuctionId(auctionId, BidStatus.ACCEPTED, BidStatus.OUTBID);
        return updatedWinning + updatedAccepted;
    }

    @Override
    public Page<Bid> findByAuctionIdPaged(UUID auctionId, Pageable pageable) {
        if (auctionId == null) {
            return Page.empty();
        }
        return jpa.findByAuctionId(auctionId, pageable).map(this::toDomain);
    }

    @Override
    public Page<Bid> findByBidderIdPaged(UUID bidderId, BidStatus status, Pageable pageable) {
        if (bidderId == null) {
            return Page.empty();
        }
        return jpa.findByBidderWithFilters(bidderId, status, pageable).map(this::toDomain);
    }

    @Override
    public boolean existsByAuctionIdAndBidderId(UUID auctionId, UUID bidderId) {
        if (auctionId == null || bidderId == null) {
            return false;
        }
        return jpa.existsByAuctionIdAndBidderId(auctionId, bidderId);
    }

    @Override
    public long countDistinctBiddersByAuctionId(UUID auctionId) {
        if (auctionId == null) {
            return 0L;
        }
        return jpa.countDistinctBiddersByAuctionId(auctionId);
    }

    public BidEntity toEntity(Bid b) {
        return new BidEntity(
                b.id(),
                b.auctionId(),
                b.bidderId(),
                b.amount(),
                b.placedAt(),
                b.status(),
                b.idempotencyKey(),
                b.maskedBidderName()
        );
    }

    public Bid toDomain(BidEntity e) {
        return new Bid(
                e.getId(),
                e.getAuctionId(),
                e.getBidderId(),
                e.getAmount(),
                e.getStatus(),
                e.getIdempotencyKey(),
                e.getMaskedBidderName(),
                e.getPlacedAt()
        );
    }
}
