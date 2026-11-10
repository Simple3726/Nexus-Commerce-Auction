package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.in.PlaceBidUseCase;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.application.port.out.HighestBidCache;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.Bid;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Service;

@Service
public class PlaceBidService implements PlaceBidUseCase {

    public static final int MAX_CAS_RETRIES = 2;

    private final AuctionRepository auctions;
    private final BidRepository bids;
    private final PlaceBidTxExecutor txExecutor;
    private final Clock clock;
    private final boolean antiSnipingEnabled;

    @Autowired
    public PlaceBidService(
            AuctionRepository auctions,
            BidRepository bids,
            PlaceBidTxExecutor txExecutor,
            Clock clock,
            @Value("${nexus.auction.anti-sniping-enabled:${ANTI_SNIPING_ENABLED:true}}") boolean antiSnipingEnabled
    ) {
        this.auctions = auctions;
        this.bids = bids;
        this.txExecutor = txExecutor;
        this.clock = clock;
        this.antiSnipingEnabled = antiSnipingEnabled;
    }

    public PlaceBidService(
            AuctionRepository auctions,
            BidRepository bids,
            HighestBidCache cache,
            DomainEventPublisher events,
            Clock clock,
            boolean antiSnipingEnabled
    ) {
        this(auctions, bids, new PlaceBidTxExecutor(auctions, bids, cache, events), clock, antiSnipingEnabled);
    }

    public PlaceBidService(
            AuctionRepository auctions,
            BidRepository bids,
            HighestBidCache cache,
            DomainEventPublisher events,
            Clock clock
    ) {
        this(auctions, bids, cache, events, clock, true);
    }

    @Override
    public BidResult placeBid(PlaceBidCommand cmd) {
        if (cmd.idempotencyKey() == null || cmd.idempotencyKey().isBlank() || cmd.idempotencyKey().length() > 100) {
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

        // 2) CAS Retry loop với từng transaction độc lập (REQUIRES_NEW)
        Instant now = clock.instant();
        for (int attempt = 0; attempt <= MAX_CAS_RETRIES; attempt++) {
            try {
                return txExecutor.executeBidAttempt(cmd, now, antiSnipingEnabled);
            } catch (OptimisticLockingFailureException e) {
                if (attempt >= MAX_CAS_RETRIES) {
                    throw new BusinessException(AuctionErrorCode.CONCURRENT_BID);
                }
            }
        }

        throw new BusinessException(AuctionErrorCode.CONCURRENT_BID);
    }
}
