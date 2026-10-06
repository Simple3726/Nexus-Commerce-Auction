package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.in.PlaceBidUseCase;
import com.nexus.auction.application.port.out.*;
import com.nexus.auction.domain.event.BidPlaced;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.Bid;
import com.nexus.common.exception.BusinessException;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PlaceBidService implements PlaceBidUseCase {
    private final AuctionRepository auctions;
    private final BidRepository bids;
    private final HighestBidCache cache;
    private final DomainEventPublisher events;
    private final Clock clock;

    public PlaceBidService(AuctionRepository auctions, BidRepository bids, HighestBidCache cache,
                           DomainEventPublisher events, Clock clock) {
        this.auctions = auctions; this.bids = bids; this.cache = cache; this.events = events; this.clock = clock;
    }

    @Override
    @Transactional
    public BidResult placeBid(PlaceBidCommand cmd) {
        // 1) Idempotency (SRS 5.3): cùng Idempotency-Key -> trả lại kết quả cũ
        var existing = bids.findByAuctionIdAndIdempotencyKey(cmd.auctionId(), cmd.idempotencyKey());
        if (existing.isPresent()) {
            Bid b = existing.get();
            return new BidResult(b.id(), b.auctionId(), b.amount(), b.amount(), b.placedAt());
        }

        Auction auction = auctions.findById(cmd.auctionId())
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        // 2) Luật nghiệp vụ nằm trong domain
        Instant now = clock.instant();
        BidPlaced event = auction.placeBid(cmd.bidderId(), cmd.amount(), now);

        // 3) Optimistic locking: 2 bid đồng thời -> 1 bên thua, báo retry
        try {
            auctions.save(auction);
        } catch (OptimisticLockingFailureException e) {
            throw new BusinessException(AuctionErrorCode.CONCURRENT_BID);
        }
        Bid bid = bids.save(new Bid(UUID.randomUUID(), auction.getId(), cmd.bidderId(), cmd.amount(),
                cmd.idempotencyKey(), now));

        // 4) Cache + outbox (cùng transaction DB -> không mất bid khi restart)
        cache.put(auction.getId(), cmd.amount(), cmd.bidderId());
        events.publish("Auction", auction.getId().toString(), BidPlaced.TYPE, event);

        return new BidResult(bid.id(), auction.getId(), bid.amount(), auction.getCurrentPrice(), now);
    }
}
