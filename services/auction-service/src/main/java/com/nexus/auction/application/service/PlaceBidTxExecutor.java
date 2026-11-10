package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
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
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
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

    private final AuctionRepository auctions;
    private final BidRepository bids;
    private final HighestBidCache cache;
    private final DomainEventPublisher events;

    @Autowired
    public PlaceBidTxExecutor(
            AuctionRepository auctions,
            BidRepository bids,
            HighestBidCache cache,
            DomainEventPublisher events
    ) {
        this.auctions = auctions;
        this.bids = bids;
        this.cache = cache;
        this.events = events;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public BidResult executeBidAttempt(PlaceBidCommand cmd, Instant now, boolean antiSnipingEnabled) {
        Auction auction = auctions.findById(cmd.auctionId())
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        // BR-07: Deep Visibility Guard cho phiên RESTRICTED (Fail-closed 404)
        // Nếu là Seller chủ phiên thì để rơi xuống auction.placeBid() nhằm ném đúng 403 SELLER_CANNOT_BID
        if (!cmd.bidderId().equals(auction.getSellerId()) && !auction.canAccess(cmd.bidderId(), false)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        Instant previousEndTime = auction.getEndTime();
        // Kiểm tra BR-09 (chống tự đấu giá, bước giá) & BR-10 (Anti-Sniping) trong Domain Aggregate
        BidPlaced event = auction.placeBid(cmd.bidderId(), cmd.amount(), now, antiSnipingEnabled);

        Auction saved = auctions.save(auction);
        if (saved != null) {
            auction = saved;
        }

        // Chuyển lượt bid dẫn đầu trước đó sang OUTBID và lưu lượt bid mới với trạng thái WINNING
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

        // Cập nhật cache và Transactional Outbox trong cùng transaction
        cache.put(auction.getId(), cmd.amount(), cmd.bidderId());
        events.publish("Auction", auction.getId().toString(), BidPlaced.TYPE, event);

        if (event.previousBidderId() != null && !event.previousBidderId().equals(cmd.bidderId())) {
            events.publish("Auction", auction.getId().toString(), BidOutbid.TYPE,
                    new BidOutbid(auction.getId(), event.previousBidderId(), cmd.bidderId(), cmd.amount(), now));
        }

        if (event.antiSnipingExtended()) {
            events.publish("Auction", auction.getId().toString(), AuctionExtended.TYPE,
                    new AuctionExtended(auction.getId(), previousEndTime, event.endTime(), event.extensionCount(), now));
        }

        return new BidResult(savedBid.id(), auction.getId(), savedBid.amount(), auction.getCurrentPrice(), now);
    }
}

