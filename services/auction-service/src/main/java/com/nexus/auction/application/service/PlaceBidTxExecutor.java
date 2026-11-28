package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.out.AuctionRealtimePublisher;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.application.port.out.HighestBidCache;
import com.nexus.auction.domain.event.AuctionExtended;
import com.nexus.auction.domain.event.AuctionSettled;
import com.nexus.auction.domain.event.BidOutbid;
import com.nexus.auction.domain.event.BidPlaced;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.application.port.in.AuctionDepositUseCase;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional executor cho từng lượt thử (attempt) đặt giá.
 * Sử dụng REQUIRES_NEW để đảm bảo khi xảy ra OptimisticLockingFailureException,
 * transaction đó rollback độc lập mà không làm nhiễm bẩn transaction coordinator
 * (tránh UnexpectedRollbackException khi retry).
 */
@Component
public class PlaceBidTxExecutor {

    private static final Logger log = LoggerFactory.getLogger(PlaceBidTxExecutor.class);

    private final AuctionRepository auctions;
    private final BidRepository bids;
    private final HighestBidCache cache;
    private final DomainEventPublisher events;
    private final AuctionDepositRepository depositRepository;
    private final AuctionDepositUseCase depositService;
    private AuctionRealtimePublisher realtimePublisher;
    private AuctionRoomCache roomCache;

    @Autowired(required = false)
    public void setRealtimePublisher(AuctionRealtimePublisher realtimePublisher) {
        this.realtimePublisher = realtimePublisher;
    }

    @Autowired(required = false)
    public void setRoomCache(AuctionRoomCache roomCache) {
        this.roomCache = roomCache;
    }

    @Autowired
    public PlaceBidTxExecutor(
            AuctionRepository auctions,
            BidRepository bids,
            HighestBidCache cache,
            DomainEventPublisher events,
            @Autowired(required = false) AuctionDepositRepository depositRepository,
            @Autowired(required = false) AuctionDepositUseCase depositService
    ) {
        this.auctions = auctions;
        this.bids = bids;
        this.cache = cache;
        this.events = events;
        this.depositRepository = depositRepository;
        this.depositService = depositService;
    }

    public PlaceBidTxExecutor(
            AuctionRepository auctions,
            BidRepository bids,
            HighestBidCache cache,
            DomainEventPublisher events
    ) {
        this(auctions, bids, cache, events, null, null);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public BidResult executeBidAttempt(PlaceBidCommand cmd, Instant now, boolean antiSnipingEnabled) {
        Auction auction = auctions.findById(cmd.auctionId())
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        // BR-09: Seller không được tự đấu giá phiên của mình
        if (cmd.bidderId().equals(auction.getSellerId())) {
            throw new BusinessException(AuctionErrorCode.SELLER_CANNOT_BID);
        }

        // BR-07: Deep Visibility Guard cho phiên RESTRICTED (Fail-closed 404)
        if (!auction.canAccess(cmd.bidderId(), false)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        // Q2: Deposit Guard - Nếu phiên yêu cầu đặt cọc, bidder phải có cọc đang HELD
        if (auction.isDepositRequired() && depositRepository != null) {
            boolean hasDeposit = depositRepository.hasHeldDeposit(auction.getId(), cmd.bidderId());
            if (!hasDeposit) {
                throw new BusinessException(AuctionErrorCode.DEPOSIT_REQUIRED,
                        "Phiên đấu giá yêu cầu đặt cọc (" + auction.getDepositAmount() + " VND) trước khi tham gia đặt giá");
            }
        }

        Instant previousEndTime = auction.getEndTime();
        boolean isBuyNow = auction.getBuyNowPrice() != null && cmd.amount().compareTo(auction.getBuyNowPrice()) >= 0;
        BigDecimal bidAmountToPlace = isBuyNow ? auction.getBuyNowPrice() : cmd.amount();

        // Kiểm tra BR-09 (chống tự đấu giá, bước giá) & BR-10 (Anti-Sniping) trong Domain Aggregate
        BidPlaced event = auction.placeBid(cmd.bidderId(), bidAmountToPlace, now, !isBuyNow && antiSnipingEnabled);

        if (isBuyNow) {
            // Q1: Chốt bán ngay lập tức cho người đặt giá >= buy_now_price
            auction.settleByBuyNow(cmd.bidderId(), now);
        }

        Auction saved = auctions.save(auction);
        if (saved != null) {
            auction = saved;
        }

        // Chuyển lượt bid dẫn đầu trước đó sang OUTBID và lưu lượt bid mới với trạng thái WINNING/WON
        bids.markPreviousWinningBidsAsOutbid(auction.getId());

        BidStatus newBidStatus = isBuyNow ? BidStatus.WON : BidStatus.WINNING;
        Bid newBid = new Bid(
                UUID.randomUUID(),
                auction.getId(),
                cmd.bidderId(),
                event.amount(),
                newBidStatus,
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

        // Cập nhật cache và Transactional Outbox trong cùng transaction
        cache.put(auction.getId(), event.amount(), cmd.bidderId());
        if (roomCache != null) {
            roomCache.evict(auction.getId());
        }
        events.publish("Auction", auction.getId().toString(), BidPlaced.TYPE, event);

        if (event.previousBidderId() != null && !event.previousBidderId().equals(cmd.bidderId())) {
            events.publish("Auction", auction.getId().toString(), BidOutbid.TYPE,
                    new BidOutbid(auction.getId(), event.previousBidderId(), cmd.bidderId(), event.amount(), now));
        }

        if (event.antiSnipingExtended()) {
            events.publish("Auction", auction.getId().toString(), AuctionExtended.TYPE,
                    new AuctionExtended(auction.getId(), previousEndTime, event.endTime(), event.extensionCount(), now));
        }

        if (isBuyNow) {
            events.publish("AUCTION", auction.getId().toString(), com.nexus.auction.domain.event.AuctionBoughtNow.TYPE,
                    new com.nexus.auction.domain.event.AuctionBoughtNow(
                            auction.getId(),
                            cmd.bidderId(),
                            auction.getSellerId(),
                            auction.getFinalPrice(),
                            now
                    ));

            AuctionSettled settledEvent = new AuctionSettled(
                    auction.getId(),
                    auction.getProductId(),
                    auction.getSkuId(),
                    auction.getSellerId(),
                    auction.getWinnerId(),
                    auction.getFinalPrice(),
                    auction.getBidCount(),
                    auction.getProductNameSnapshot(),
                    auction.getImageUrlSnapshot(),
                    auction.getReservationId(),
                    auction.getSettledAt(),
                    auction.getPaymentDeadlineAt()
            );
            events.publish("AUCTION", auction.getId().toString(), AuctionSettled.TYPE, settledEvent);

            if (depositService != null && auction.isDepositRequired()) {
                try {
                    depositService.releaseNonWinnerDeposits(auction.getId(), cmd.bidderId());
                } catch (Exception ex) {
                    log.error("Failed to release non-winner deposits on buy now for auction {}: {}", auction.getId(), ex.getMessage());
                }
            }
        }

        if (realtimePublisher != null) {
            int uniqueBidders = Math.max(1, (int) bids.countDistinctBiddersByAuctionId(auction.getId()));
            long endsInSeconds = auction.getEndTime() != null
                    ? Math.max(0L, java.time.Duration.between(now, auction.getEndTime()).getSeconds())
                    : 0L;
            realtimePublisher.publishAuctionUpdate(new AuctionRealtimeUpdate(
                    isBuyNow ? "AUCTION_SETTLED" : "BID_PLACED",
                    auction.getId(),
                    auction.getStatus().name(),
                    auction.getCurrentPrice(),
                    auction.minimumNextBid(),
                    auction.getBidCount(),
                    auction.getEndTime(),
                    endsInSeconds,
                    auction.getExtensionCount(),
                    event.antiSnipingExtended(),
                    savedBid.maskedBidderName(),
                    new AuctionRealtimeUpdate.LatestBidSnapshot(
                            savedBid.id(),
                            savedBid.maskedBidderName(),
                            savedBid.amount(),
                            savedBid.placedAt(),
                            cmd.bidderId()
                    ),
                    uniqueBidders
            ));
        }

        return new BidResult(savedBid.id(), auction.getId(), savedBid.amount(), auction.getCurrentPrice(), now);
    }
}

