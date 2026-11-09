package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.in.PlaceBidUseCase;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.application.port.out.HighestBidCache;
import com.nexus.auction.domain.event.AuctionExtended;
import com.nexus.auction.domain.event.BidOutbid;
import com.nexus.auction.domain.event.BidPlaced;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PlaceBidService implements PlaceBidUseCase {

    public static final int MAX_CAS_RETRIES = 2;

    private final AuctionRepository auctions;
    private final BidRepository bids;
    private final HighestBidCache cache;
    private final DomainEventPublisher events;
    private final Clock clock;
    private final boolean antiSnipingEnabled;

    public PlaceBidService(
            AuctionRepository auctions,
            BidRepository bids,
            HighestBidCache cache,
            DomainEventPublisher events,
            Clock clock
    ) {
        this(auctions, bids, cache, events, clock, true);
    }

    @Autowired
    public PlaceBidService(
            AuctionRepository auctions,
            BidRepository bids,
            HighestBidCache cache,
            DomainEventPublisher events,
            Clock clock,
            @Value("${nexus.auction.anti-sniping-enabled:${ANTI_SNIPING_ENABLED:true}}") boolean antiSnipingEnabled
    ) {
        this.auctions = auctions;
        this.bids = bids;
        this.cache = cache;
        this.events = events;
        this.clock = clock;
        this.antiSnipingEnabled = antiSnipingEnabled;
    }

    @Override
    @Transactional
    public BidResult placeBid(PlaceBidCommand cmd) {
        if (cmd.idempotencyKey() == null || cmd.idempotencyKey().isBlank()) {
            throw new BusinessException(AuctionErrorCode.INVALID_IDEMPOTENCY_KEY);
        }

        // 1) Idempotency (BR-11 / E5): cùng Idempotency-Key -> trả lại kết quả cũ mà không cộng bước giá lần 2
        Optional<Bid> existing = bids.findByAuctionIdAndBidderIdAndIdempotencyKey(
                cmd.auctionId(), cmd.bidderId(), cmd.idempotencyKey()
        );
        if (existing.isPresent()) {
            Bid b = existing.get();
            BigDecimal currentPrice = auctions.findById(cmd.auctionId())
                    .map(Auction::getCurrentPrice)
                    .orElse(b.amount());
            return new BidResult(b.id(), b.auctionId(), b.amount(), currentPrice, b.placedAt());
        }

        // 2) Optimistic Locking (@Version) + Retry nội bộ tối đa 2 lần (BR-11 / E1)
        Instant now = clock.instant();
        Auction auction = null;
        BidPlaced event = null;
        Instant previousEndTime = null;

        for (int attempt = 0; attempt <= MAX_CAS_RETRIES; attempt++) {
            auction = auctions.findById(cmd.auctionId())
                    .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

            previousEndTime = auction.getEndTime();
            // Kiểm tra BR-09 (chống tự đấu giá, bước giá) & BR-10 (Anti-Sniping) trong Domain Aggregate
            event = auction.placeBid(cmd.bidderId(), cmd.amount(), now, antiSnipingEnabled);

            try {
                Auction saved = auctions.save(auction);
                if (saved != null) {
                    auction = saved;
                }
                break;
            } catch (OptimisticLockingFailureException e) {
                if (attempt >= MAX_CAS_RETRIES) {
                    throw new BusinessException(AuctionErrorCode.CONCURRENT_BID);
                }
            }
        }

        // 3) Chuyển lượt bid dẫn đầu trước đó sang OUTBID và lưu lượt bid mới với trạng thái WINNING
        bids.markPreviousWinningBidsAsOutbid(auction.getId());

        Bid newBid = new Bid(
                UUID.randomUUID(),
                auction.getId(),
                cmd.bidderId(),
                cmd.amount(),
                BidStatus.WINNING,
                cmd.idempotencyKey(),
                Bid.maskBidder(cmd.bidderId(), null),
                now
        );

        Bid savedBid;
        try {
            savedBid = bids.save(newBid);
            if (savedBid == null) {
                savedBid = newBid;
            }
        } catch (DataIntegrityViolationException dupEx) {
            Optional<Bid> raceWinner = bids.findByAuctionIdAndBidderIdAndIdempotencyKey(
                    cmd.auctionId(), cmd.bidderId(), cmd.idempotencyKey()
            );
            if (raceWinner.isPresent()) {
                Bid b = raceWinner.get();
                return new BidResult(b.id(), b.auctionId(), b.amount(), auction.getCurrentPrice(), b.placedAt());
            }
            throw dupEx;
        }

        // 4) Cập nhật cache + phát sự kiện qua Outbox (BR-10, BR-11)
        cache.put(auction.getId(), cmd.amount(), cmd.bidderId());
        events.publish("Auction", auction.getId().toString(), BidPlaced.TYPE, event);

        if (event.previousBidderId() != null && !event.previousBidderId().equals(cmd.bidderId())) {
            BidOutbid outbidEvent = new BidOutbid(
                    auction.getId(),
                    event.previousBidderId(),
                    cmd.bidderId(),
                    cmd.amount(),
                    now
            );
            events.publish("Auction", auction.getId().toString(), BidOutbid.TYPE, outbidEvent);
        }

        if (event.antiSnipingExtended()) {
            AuctionExtended extendedEvent = new AuctionExtended(
                    auction.getId(),
                    previousEndTime,
                    event.endTime(),
                    event.extensionCount(),
                    now
            );
            events.publish("Auction", auction.getId().toString(), AuctionExtended.TYPE, extendedEvent);
        }

        return new BidResult(savedBid.id(), auction.getId(), savedBid.amount(), auction.getCurrentPrice(), now);
    }
}
