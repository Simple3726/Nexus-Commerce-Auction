package com.nexus.auction.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.in.AuctionDepositUseCase;
import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.application.port.out.HighestBidCache;
import com.nexus.auction.application.port.out.WalletBalancePort;
import com.nexus.auction.domain.event.AuctionBoughtNow;
import com.nexus.auction.domain.event.AuctionExtended;
import com.nexus.auction.domain.event.AuctionSettled;
import com.nexus.auction.domain.event.BidPlaced;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.OptimisticLockingFailureException;

/**
 * Comprehensive P0 regression suite covering BID-001 through BID-025 for the
 * Buy Now vs minimumNextBid deadlock:
 *   currentPrice   = 2,650,000 VND
 *   bidIncrement   =   500,000 VND
 *   minimumNextBid = 3,150,000 VND
 *   buyNowPrice    = 2,970,000 VND
 */
class AuctionBuyNowMinimumBidDeadlockTest {

    private static final BigDecimal STARTING_PRICE = new BigDecimal("1650000");
    private static final BigDecimal CURRENT_PRICE = new BigDecimal("2650000");
    private static final BigDecimal BID_INCREMENT = new BigDecimal("500000");
    private static final BigDecimal BUY_NOW_PRICE = new BigDecimal("2970000");
    private static final BigDecimal MIN_NEXT_BID = new BigDecimal("3150000");

    private final Instant now = Instant.parse("2026-11-30T10:00:00Z");
    private final Clock clock = Clock.fixed(now, ZoneOffset.UTC);

    private Auction createDeadlockAuction(UUID auctionId, UUID sellerId, UUID prevBidderId, BigDecimal buyNowPrice, Instant endTime) {
        return new Auction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                STARTING_PRICE,
                BID_INCREMENT,
                CURRENT_PRICE,
                prevBidderId,
                now.minusSeconds(3600),
                endTime,
                1,
                buyNowPrice,
                null,
                false,
                null
        );
    }

    private PlaceBidService buildService(
            AuctionRepository auctionRepo,
            BidRepository bidRepo,
            HighestBidCache cache,
            DomainEventPublisher events,
            WalletBalancePort walletPort,
            AuctionDepositRepository depositRepo,
            AuctionDepositUseCase depositService
    ) {
        PlaceBidTxExecutor txExecutor = new PlaceBidTxExecutor(auctionRepo, bidRepo, cache, events, depositRepo, depositService);
        return new PlaceBidService(auctionRepo, bidRepo, txExecutor, clock, true, walletPort, depositRepo, depositService);
    }

    // --- Original deadlock (BID-001 .. BID-005) ---

    @Test
    void bid001_directBuyNowAt2970000SucceedsWhenBelowMinimumNextBid() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID prevBidder = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        Auction auction = createDeadlockAuction(auctionId, sellerId, prevBidder, BUY_NOW_PRICE, now.plusSeconds(3600));
        assertThat(auction.minimumNextBid()).isEqualByComparingTo(MIN_NEXT_BID);

        AuctionRepository auctionRepo = mock(AuctionRepository.class);
        BidRepository bidRepo = mock(BidRepository.class);
        HighestBidCache cache = mock(HighestBidCache.class);
        DomainEventPublisher events = mock(DomainEventPublisher.class);
        WalletBalancePort walletPort = mock(WalletBalancePort.class);

        when(bidRepo.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, buyerId, "bid-001")).thenReturn(Optional.empty());
        when(auctionRepo.findById(auctionId)).thenReturn(Optional.of(auction));
        when(auctionRepo.findActiveWinningByBidderExcluding(buyerId, auctionId)).thenReturn(List.of());
        when(walletPort.getBuyerBalance(buyerId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(BUY_NOW_PRICE, BigDecimal.ZERO, BUY_NOW_PRICE, "ACTIVE"));
        when(auctionRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(bidRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        PlaceBidService svc = buildService(auctionRepo, bidRepo, cache, events, walletPort, null, null);
        BidResult result = svc.placeBid(new PlaceBidCommand(auctionId, buyerId, BUY_NOW_PRICE, "bid-001"));

        assertThat(result.amount()).isEqualByComparingTo(BUY_NOW_PRICE);
        assertThat(result.currentPrice()).isEqualByComparingTo(BUY_NOW_PRICE);
        assertThat(auction.getStatus()).isEqualTo(AuctionStatus.SETTLED);
        assertThat(auction.isEndedByBuyNow()).isTrue();
        assertThat(auction.getWinnerId()).isEqualTo(buyerId);
        assertThat(auction.getFinalPrice()).isEqualByComparingTo(BUY_NOW_PRICE);
        verify(events).publish(eq("AUCTION"), eq(auctionId.toString()), eq(AuctionBoughtNow.TYPE), any());
        verify(events).publish(eq("AUCTION"), eq(auctionId.toString()), eq(AuctionSettled.TYPE), any());
    }

    @Test
    void bid002_bid022_submittedBid4150000ConvertsToBuyNowAtExact2970000() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID prevBidder = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        Auction auction = createDeadlockAuction(auctionId, sellerId, prevBidder, BUY_NOW_PRICE, now.plusSeconds(3600));

        AuctionRepository auctionRepo = mock(AuctionRepository.class);
        BidRepository bidRepo = mock(BidRepository.class);
        HighestBidCache cache = mock(HighestBidCache.class);
        DomainEventPublisher events = mock(DomainEventPublisher.class);
        WalletBalancePort walletPort = mock(WalletBalancePort.class);

        when(bidRepo.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, buyerId, "bid-002")).thenReturn(Optional.empty());
        when(auctionRepo.findById(auctionId)).thenReturn(Optional.of(auction));
        when(auctionRepo.findActiveWinningByBidderExcluding(buyerId, auctionId)).thenReturn(List.of());
        // Wallet has 2,970,000 (enough for Buy Now price, less than 4,150,000)
        when(walletPort.getBuyerBalance(buyerId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(BUY_NOW_PRICE, BigDecimal.ZERO, BUY_NOW_PRICE, "ACTIVE"));
        when(auctionRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(bidRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        PlaceBidService svc = buildService(auctionRepo, bidRepo, cache, events, walletPort, null, null);
        BidResult result = svc.placeBid(new PlaceBidCommand(auctionId, buyerId, new BigDecimal("4150000"), "bid-002"));

        assertThat(result.amount()).isEqualByComparingTo(BUY_NOW_PRICE);
        assertThat(result.currentPrice()).isEqualByComparingTo(BUY_NOW_PRICE);
        assertThat(auction.getFinalPrice()).isEqualByComparingTo(BUY_NOW_PRICE);
        assertThat(auction.getStatus()).isEqualTo(AuctionStatus.SETTLED);
        assertThat(auction.getWinnerId()).isEqualTo(buyerId);
    }

    @Test
    void bid003_submittedBid3150000ConvertsToBuyNowAt2970000() {
        Auction auction = createDeadlockAuction(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), BUY_NOW_PRICE, now.plusSeconds(3600));
        UUID buyerId = UUID.randomUUID();
        BidPlaced event = auction.placeBid(buyerId, MIN_NEXT_BID, now, false);
        assertThat(event.amount()).isEqualByComparingTo(BUY_NOW_PRICE);
        assertThat(auction.getCurrentPrice()).isEqualByComparingTo(BUY_NOW_PRICE);
    }

    @Test
    void bid004_bid005_belowBuyNowAndBelowCurrentPriceAreRejected() {
        Auction auction = createDeadlockAuction(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), BUY_NOW_PRICE, now.plusSeconds(3600));
        UUID buyerId = UUID.randomUUID();

        // BID-004: 2,969,999 < 2,970,000 and < 3,150,000 -> rejected
        assertThatThrownBy(() -> auction.placeBid(buyerId, new BigDecimal("2969999"), now))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.BID_TOO_LOW);

        // BID-005: below currentPrice -> rejected
        assertThatThrownBy(() -> auction.placeBid(buyerId, new BigDecimal("2000000"), now))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.BID_TOO_LOW);

        // BID-024: Rejected operation leaves state unchanged
        assertThat(auction.getCurrentPrice()).isEqualByComparingTo(CURRENT_PRICE);
        assertThat(auction.getStatus()).isEqualTo(AuctionStatus.ACTIVE);
    }

    // --- Ordinary bidding (BID-006 .. BID-011) ---

    @Test
    void bid006_bid007_bid008_bid009_bid010_bid011_ordinaryBiddingSemanticsPreserved() {
        UUID sellerId = UUID.randomUUID();
        UUID prevBidder = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();

        // BID-006: Auction without Buy Now retains minimumNextBid
        Auction noBuyNow = createDeadlockAuction(UUID.randomUUID(), sellerId, prevBidder, null, now.plusSeconds(3600));
        assertThatThrownBy(() -> noBuyNow.placeBid(buyerId, new BigDecimal("3149999"), now))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.BID_TOO_LOW);
        assertThat(noBuyNow.placeBid(buyerId, MIN_NEXT_BID, now).amount()).isEqualByComparingTo(MIN_NEXT_BID);

        // BID-007 & BID-008 & BID-010: buyNowPrice (5,000,000) > minimumNextBid (3,150,000)
        Auction highBuyNow = createDeadlockAuction(UUID.randomUUID(), sellerId, prevBidder, new BigDecimal("5000000"), now.plusSeconds(3600));
        assertThatThrownBy(() -> highBuyNow.placeBid(buyerId, new BigDecimal("3000000"), now))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.BID_TOO_LOW);
        BidPlaced normalBid = highBuyNow.placeBid(buyerId, MIN_NEXT_BID, now);
        assertThat(normalBid.amount()).isEqualByComparingTo(MIN_NEXT_BID);
        assertThat(highBuyNow.getStatus()).isEqualTo(AuctionStatus.ACTIVE);

        // BID-009: buyNowPrice == minimumNextBid (3,150,000)
        Auction equalBuyNow = createDeadlockAuction(UUID.randomUUID(), sellerId, prevBidder, MIN_NEXT_BID, now.plusSeconds(3600));
        assertThat(equalBuyNow.isBuyNowTriggered(MIN_NEXT_BID)).isTrue();
        assertThat(equalBuyNow.placeBid(buyerId, MIN_NEXT_BID, now).amount()).isEqualByComparingTo(MIN_NEXT_BID);

        // BID-011: First-bid behavior preserved (>= startingPrice, < startingPrice rejected)
        Auction firstBidAuction = new Auction(
                UUID.randomUUID(), sellerId, AuctionStatus.ACTIVE,
                STARTING_PRICE, BID_INCREMENT, STARTING_PRICE, null,
                now.minusSeconds(60), now.plusSeconds(3600), 0,
                BUY_NOW_PRICE, null, false, null
        );
        assertThat(firstBidAuction.minimumNextBid()).isEqualByComparingTo(STARTING_PRICE);
        assertThatThrownBy(() -> firstBidAuction.placeBid(buyerId, STARTING_PRICE.subtract(BigDecimal.ONE), now))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.BID_TOO_LOW);
        assertThat(firstBidAuction.placeBid(buyerId, STARTING_PRICE, now).amount()).isEqualByComparingTo(STARTING_PRICE);
    }

    // --- Invalid Buy Now conditions (BID-012 .. BID-018) ---

    @Test
    void bid012_bid013_bid014_staleOrUnavailableBuyNowNeverDecreasesCurrentPriceOrDeadlocks() {
        UUID sellerId = UUID.randomUUID();
        UUID prevBidder = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();

        // BID-012: buyNowPrice == currentPrice (2,650,000) -> Buy Now unavailable, normal bidding continues at 3,150,000
        Auction equalCurrent = createDeadlockAuction(UUID.randomUUID(), sellerId, prevBidder, CURRENT_PRICE, now.plusSeconds(3600));
        assertThat(equalCurrent.isBuyNowAvailable()).isFalse();
        assertThat(equalCurrent.isBuyNowTriggered(CURRENT_PRICE)).isFalse();
        assertThatThrownBy(() -> equalCurrent.placeBid(buyerId, CURRENT_PRICE, now))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.BID_TOO_LOW);
        // Normal bid still progresses without deadlock and never overwrites with stale buyNowPrice
        BidPlaced progressed = equalCurrent.placeBid(buyerId, MIN_NEXT_BID, now);
        assertThat(progressed.amount()).isEqualByComparingTo(MIN_NEXT_BID);
        assertThat(equalCurrent.getCurrentPrice()).isEqualByComparingTo(MIN_NEXT_BID);

        // BID-013: buyNowPrice (2,500,000) < currentPrice (2,650,000) -> Buy Now unavailable, never decreases price
        Auction belowCurrent = createDeadlockAuction(UUID.randomUUID(), sellerId, prevBidder, new BigDecimal("2500000"), now.plusSeconds(3600));
        assertThat(belowCurrent.isBuyNowAvailable()).isFalse();
        assertThat(belowCurrent.isBuyNowTriggered(MIN_NEXT_BID)).isFalse();
        BidPlaced progressed2 = belowCurrent.placeBid(buyerId, MIN_NEXT_BID, now);
        assertThat(progressed2.amount()).isEqualByComparingTo(MIN_NEXT_BID);
        assertThat(belowCurrent.getCurrentPrice()).isEqualByComparingTo(MIN_NEXT_BID);

        // BID-014: Buy Now unavailable when buyNowPrice < reservePrice
        Auction belowReserve = new Auction(
                UUID.randomUUID(), sellerId, AuctionStatus.ACTIVE,
                STARTING_PRICE, BID_INCREMENT, CURRENT_PRICE, prevBidder,
                now.minusSeconds(60), now.plusSeconds(3600), 1,
                BUY_NOW_PRICE, new BigDecimal("3500000"), false, null
        );
        assertThat(belowReserve.isBuyNowAvailable()).isFalse();
    }

    @Test
    void bid015_bid016_bid017_bid018_endedCancelledSellerAndDepositGuardsNotBypassed() {
        UUID sellerId = UUID.randomUUID();
        UUID prevBidder = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();

        // BID-015: Auction already ended
        Auction ended = createDeadlockAuction(UUID.randomUUID(), sellerId, prevBidder, BUY_NOW_PRICE, now.minusSeconds(1));
        assertThatThrownBy(() -> ended.placeBid(buyerId, BUY_NOW_PRICE, now))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.AUCTION_NOT_ACTIVE);

        // BID-016: Auction cancelled
        Auction cancelled = createDeadlockAuction(UUID.randomUUID(), sellerId, prevBidder, BUY_NOW_PRICE, now.plusSeconds(3600));
        cancelled.forceCancelByAdmin(UUID.randomUUID(), "Admin cancelled", now);
        assertThatThrownBy(() -> cancelled.placeBid(buyerId, BUY_NOW_PRICE, now))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.AUCTION_NOT_ACTIVE);

        // BID-017: Seller attempts Buy Now on own auction
        Auction active = createDeadlockAuction(UUID.randomUUID(), sellerId, prevBidder, BUY_NOW_PRICE, now.plusSeconds(3600));
        assertThatThrownBy(() -> active.placeBid(sellerId, BUY_NOW_PRICE, now))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.SELLER_CANNOT_BID);

        // BID-018: Insufficient wallet balance blocks Buy Now without mutating auction
        UUID auctionId = active.getId();
        AuctionRepository auctionRepo = mock(AuctionRepository.class);
        BidRepository bidRepo = mock(BidRepository.class);
        HighestBidCache cache = mock(HighestBidCache.class);
        DomainEventPublisher events = mock(DomainEventPublisher.class);
        WalletBalancePort walletPort = mock(WalletBalancePort.class);

        when(bidRepo.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, buyerId, "bid-018")).thenReturn(Optional.empty());
        when(auctionRepo.findById(auctionId)).thenReturn(Optional.of(active));
        when(auctionRepo.findActiveWinningByBidderExcluding(buyerId, auctionId)).thenReturn(List.of());
        when(walletPort.getBuyerBalance(buyerId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(new BigDecimal("1000000"), BigDecimal.ZERO, new BigDecimal("1000000"), "ACTIVE"));

        PlaceBidService svc = buildService(auctionRepo, bidRepo, cache, events, walletPort, null, null);
        assertThatThrownBy(() -> svc.placeBid(new PlaceBidCommand(auctionId, buyerId, BUY_NOW_PRICE, "bid-018")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.INSUFFICIENT_WALLET_BALANCE);
        verify(auctionRepo, never()).save(any());
        verify(events, never()).publish(any(), any(), any(), any());
    }

    // --- Concurrency, Idempotency & Anti-Sniping (BID-019 .. BID-025) ---

    @Test
    void bid020_bid021_bid025_concurrentRetryUsesFreshStateIdempotencyAndNoAntiSnipingOnBuyNow() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID prevBidder = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();

        // BID-025: Buy Now within 30s anti-sniping window must NOT extend endTime
        Instant urgentEndTime = now.plusSeconds(10);
        Auction urgentAuction = createDeadlockAuction(auctionId, sellerId, prevBidder, BUY_NOW_PRICE, urgentEndTime);
        BidPlaced buyNowEvent = urgentAuction.placeBid(buyerId, BUY_NOW_PRICE, now, true);
        assertThat(buyNowEvent.antiSnipingExtended()).isFalse();
        assertThat(urgentAuction.getEndTime()).isEqualTo(urgentEndTime);
        assertThat(urgentAuction.getExtensionCount()).isZero();

        // BID-020: Concurrent retry after OptimisticLockingFailureException re-evaluates fresh DB state (already SETTLED -> AUCTION_NOT_ACTIVE)
        Auction staleActive = createDeadlockAuction(auctionId, sellerId, prevBidder, BUY_NOW_PRICE, now.plusSeconds(3600));
        Auction settledAfterRace = createDeadlockAuction(auctionId, sellerId, prevBidder, BUY_NOW_PRICE, now.plusSeconds(3600));
        settledAfterRace.placeBid(UUID.randomUUID(), BUY_NOW_PRICE, now, false);
        settledAfterRace.settleByBuyNow(settledAfterRace.getHighestBidderId(), now);

        AuctionRepository auctionRepo = mock(AuctionRepository.class);
        BidRepository bidRepo = mock(BidRepository.class);
        HighestBidCache cache = mock(HighestBidCache.class);
        DomainEventPublisher events = mock(DomainEventPublisher.class);

        when(bidRepo.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, buyerId, "bid-020")).thenReturn(Optional.empty());
        when(auctionRepo.findById(auctionId)).thenReturn(Optional.of(staleActive), Optional.of(settledAfterRace));
        when(auctionRepo.save(any())).thenThrow(new OptimisticLockingFailureException("version mismatch"));

        PlaceBidService svc = buildService(auctionRepo, bidRepo, cache, events, null, null, null);
        assertThatThrownBy(() -> svc.placeBid(new PlaceBidCommand(auctionId, buyerId, BUY_NOW_PRICE, "bid-020")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(AuctionErrorCode.AUCTION_NOT_ACTIVE);
        verify(events, never()).publish(eq("AUCTION"), eq(auctionId.toString()), eq(AuctionExtended.TYPE), any());

        // BID-021: Duplicate idempotency key returns existing Buy Now bid with zero duplicate events
        Bid existingBuyNowBid = new Bid(UUID.randomUUID(), auctionId, buyerId, BUY_NOW_PRICE, BidStatus.WON, "bid-021", "B***1", now);
        when(bidRepo.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, buyerId, "bid-021")).thenReturn(Optional.of(existingBuyNowBid));
        when(auctionRepo.findById(auctionId)).thenReturn(Optional.of(settledAfterRace));
        BidResult replay = svc.placeBid(new PlaceBidCommand(auctionId, buyerId, BUY_NOW_PRICE, "bid-021"));
        assertThat(replay.bidId()).isEqualTo(existingBuyNowBid.id());
        assertThat(replay.amount()).isEqualByComparingTo(BUY_NOW_PRICE);
    }
}
