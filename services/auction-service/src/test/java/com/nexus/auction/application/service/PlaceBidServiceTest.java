package com.nexus.auction.application.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.nexus.auction.application.dto.AuctionDepositResponse;
import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.in.AuctionDepositUseCase;
import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.application.port.out.HighestBidCache;
import com.nexus.auction.application.port.out.WalletBalancePort;
import com.nexus.auction.domain.event.AuctionExtended;
import com.nexus.auction.domain.event.BidOutbid;
import com.nexus.auction.domain.event.BidPlaced;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionDeposit;
import com.nexus.auction.domain.model.AuctionDepositStatus;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.OptimisticLockingFailureException;

@ExtendWith(MockitoExtension.class)
class PlaceBidServiceTest {

    private final Instant now = Instant.parse("2026-11-08T10:00:00Z");
    private final Clock clock = Clock.fixed(now, ZoneOffset.UTC);

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private BidRepository bidRepository;

    @Mock
    private HighestBidCache highestBidCache;

    @Mock
    private DomainEventPublisher eventPublisher;

    private PlaceBidService placeBidService;

    @BeforeEach
    void setUp() {
        placeBidService = new PlaceBidService(
                auctionRepository,
                bidRepository,
                highestBidCache,
                eventPublisher,
                clock,
                true
        );
    }

    @Test
    void br11_idempotency_duplicateKeyReturnsExistingBidWithoutModifyingAuction() {
        UUID auctionId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        UUID existingBidId = UUID.randomUUID();
        Bid existingBid = new Bid(
                existingBidId,
                auctionId,
                bidderId,
                new BigDecimal("150000"),
                BidStatus.WINNING,
                "idem-key-123",
                "B***R #1234",
                now.minusSeconds(10)
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-key-123"))
                .thenReturn(Optional.of(existingBid));
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.empty());

        PlaceBidCommand cmd = new PlaceBidCommand(auctionId, bidderId, new BigDecimal("150000"), "idem-key-123");
        BidResult result = placeBidService.placeBid(cmd);

        assertEquals(existingBidId, result.bidId());
        assertEquals(new BigDecimal("150000"), result.amount());
        verify(auctionRepository, never()).save(any());
        verify(bidRepository, never()).save(any());
        verify(eventPublisher, never()).publish(any(), any(), any(), any());
    }

    @Test
    void br11_optimisticLocking_retriesAndSucceedsWhenBidStillHighEnough() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderA = UUID.randomUUID();
        UUID bidderB = UUID.randomUUID();

        // First read: price is 100, increment 10
        Auction firstRead = new Auction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("100"),
                new BigDecimal("10"),
                new BigDecimal("100"),
                bidderA,
                now.minusSeconds(600),
                now.plusSeconds(3600),
                1
        );

        // Concurrent update happened: price became 110 (version 2), our bid is 130 (>= 110 + 10)
        Auction secondRead = new Auction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("100"),
                new BigDecimal("10"),
                new BigDecimal("110"),
                bidderA,
                now.minusSeconds(600),
                now.plusSeconds(3600),
                2
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderB, "idem-retry"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId))
                .thenReturn(Optional.of(firstRead))
                .thenReturn(Optional.of(secondRead));
        when(auctionRepository.save(any(Auction.class)))
                .thenThrow(new OptimisticLockingFailureException("Version conflict v1"))
                .thenAnswer(inv -> inv.getArgument(0));
        when(bidRepository.save(any(Bid.class))).thenAnswer(inv -> inv.getArgument(0));

        PlaceBidCommand cmd = new PlaceBidCommand(auctionId, bidderB, new BigDecimal("130"), "idem-retry");
        BidResult result = placeBidService.placeBid(cmd);

        assertEquals(new BigDecimal("130"), result.currentPrice());
        verify(auctionRepository, times(2)).save(any(Auction.class));
        verify(bidRepository).markPreviousWinningBidsAsOutbid(auctionId);
        verify(eventPublisher).publish(eq("Auction"), eq(auctionId.toString()), eq(BidPlaced.TYPE), any(BidPlaced.class));
        verify(eventPublisher).publish(eq("Auction"), eq(auctionId.toString()), eq(BidOutbid.TYPE), any(BidOutbid.class));
    }

    @Test
    void br11_optimisticLocking_whenConcurrentBidPushesMinimumAboveOurAmount_throwsBidTooLowOnRetry() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderA = UUID.randomUUID();
        UUID bidderB = UUID.randomUUID();

        Auction firstRead = new Auction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("100"),
                new BigDecimal("10"),
                new BigDecimal("100"),
                null,
                now.minusSeconds(600),
                now.plusSeconds(3600),
                0
        );

        // Concurrent bid pushed currentPrice to 120 -> minimumNextBid is now 130 > our bid of 115!
        Auction secondRead = new Auction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("100"),
                new BigDecimal("10"),
                new BigDecimal("120"),
                bidderA,
                now.minusSeconds(600),
                now.plusSeconds(3600),
                1
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderB, "idem-low"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId))
                .thenReturn(Optional.of(firstRead))
                .thenReturn(Optional.of(secondRead));
        when(auctionRepository.save(any(Auction.class)))
                .thenThrow(new OptimisticLockingFailureException("Version conflict v0"));

        PlaceBidCommand cmd = new PlaceBidCommand(auctionId, bidderB, new BigDecimal("115"), "idem-low");
        BusinessException ex = assertThrows(BusinessException.class, () -> placeBidService.placeBid(cmd));

        assertEquals(AuctionErrorCode.BID_TOO_LOW, ex.getErrorCode());
    }

    @Test
    void br11_optimisticLocking_exhaustingMaxRetries_throwsConcurrentBid() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-conflict"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenAnswer(inv -> Optional.of(new Auction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("100"),
                new BigDecimal("10"),
                new BigDecimal("100"),
                null,
                now.minusSeconds(600),
                now.plusSeconds(3600),
                0
        )));
        when(auctionRepository.save(any(Auction.class)))
                .thenThrow(new OptimisticLockingFailureException("Continuous conflict"));

        PlaceBidCommand cmd = new PlaceBidCommand(auctionId, bidderId, new BigDecimal("200"), "idem-conflict");
        BusinessException ex = assertThrows(BusinessException.class, () -> placeBidService.placeBid(cmd));

        assertEquals(AuctionErrorCode.CONCURRENT_BID, ex.getErrorCode());
        verify(auctionRepository, times(PlaceBidService.MAX_CAS_RETRIES + 1)).save(any(Auction.class));
    }

    @Test
    void br10_placeBidInLast30Seconds_publishesAuctionExtendedEvent() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();

        // Auction ends in 20 seconds -> triggers Anti-Sniping (+5 minutes)
        Auction endingSoon = new Auction(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("100"),
                new BigDecimal("10"),
                new BigDecimal("100"),
                null,
                now.minus(Duration.ofHours(1)),
                now.plus(Duration.ofSeconds(20)),
                0
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-snipe"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(endingSoon));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bidRepository.save(any(Bid.class))).thenAnswer(inv -> inv.getArgument(0));

        PlaceBidCommand cmd = new PlaceBidCommand(auctionId, bidderId, new BigDecimal("100"), "idem-snipe");
        placeBidService.placeBid(cmd);

        verify(eventPublisher).publish(
                eq("Auction"),
                eq(auctionId.toString()),
                eq(AuctionExtended.TYPE),
                any(AuctionExtended.class)
        );
    }

    @Test
    void br07_placeBid_restrictedAuction_whenBidderAllowed_succeeds() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID allowedBidder = UUID.randomUUID();

        Auction restrictedAuction = new Auction(
                auctionId,
                UUID.randomUUID(),
                UUID.randomUUID(),
                sellerId,
                "VIP Auction",
                "http://image.png",
                new BigDecimal("100"),
                new BigDecimal("10"),
                VisibilityType.RESTRICTED,
                new BigDecimal("100"),
                null,
                0,
                now.minusSeconds(600),
                now.plusSeconds(3600),
                now.plusSeconds(3600),
                0,
                2,
                AuctionStatus.ACTIVE,
                null, null, null, null,
                null, null, null, null, null,
                null, 0, now, now,
                List.of(allowedBidder)
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, allowedBidder, "idem-vip"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(restrictedAuction));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bidRepository.save(any(Bid.class))).thenAnswer(inv -> inv.getArgument(0));

        PlaceBidCommand cmd = new PlaceBidCommand(auctionId, allowedBidder, new BigDecimal("100"), "idem-vip");
        BidResult result = placeBidService.placeBid(cmd);

        assertNotNull(result);
        assertEquals(new BigDecimal("100"), result.amount());
    }

    @Test
    void br07_placeBid_restrictedAuction_whenBidderNotAllowed_throwsAuctionNotFound() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID allowedBidder = UUID.randomUUID();
        UUID strangerBidder = UUID.randomUUID();

        Auction restrictedAuction = new Auction(
                auctionId,
                UUID.randomUUID(),
                UUID.randomUUID(),
                sellerId,
                "VIP Auction",
                "http://image.png",
                new BigDecimal("100"),
                new BigDecimal("10"),
                VisibilityType.RESTRICTED,
                new BigDecimal("100"),
                null,
                0,
                now.minusSeconds(600),
                now.plusSeconds(3600),
                now.plusSeconds(3600),
                0,
                2,
                AuctionStatus.ACTIVE,
                null, null, null, null,
                null, null, null, null, null,
                null, 0, now, now,
                List.of(allowedBidder)
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, strangerBidder, "idem-stranger"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(restrictedAuction));

        PlaceBidCommand cmd = new PlaceBidCommand(auctionId, strangerBidder, new BigDecimal("100"), "idem-stranger");
        BusinessException ex = assertThrows(BusinessException.class, () -> placeBidService.placeBid(cmd));

        assertEquals(AuctionErrorCode.AUCTION_NOT_FOUND, ex.getErrorCode());
        verify(auctionRepository, never()).save(any());
        verify(bidRepository, never()).save(any());
    }

    @Test
    void placeBid_invalidIdempotencyKey_throwsInvalidIdempotencyKey() {
        UUID auctionId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();

        PlaceBidCommand nullKey = new PlaceBidCommand(auctionId, bidderId, new BigDecimal("100"), null);
        assertThrows(BusinessException.class, () -> placeBidService.placeBid(nullKey));

        PlaceBidCommand emptyKey = new PlaceBidCommand(auctionId, bidderId, new BigDecimal("100"), "   ");
        assertThrows(BusinessException.class, () -> placeBidService.placeBid(emptyKey));

        String tooLong = "x".repeat(101);
        PlaceBidCommand longKey = new PlaceBidCommand(auctionId, bidderId, new BigDecimal("100"), tooLong);
        assertThrows(BusinessException.class, () -> placeBidService.placeBid(longKey));
    }

    @Test
    void walletCheck_firstBidWithSufficientBalance_autoDepositsAndSucceeds() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction activeAuction = new Auction(
                auctionId, sellerId, AuctionStatus.ACTIVE,
                new BigDecimal("3000000"), new BigDecimal("100000"), new BigDecimal("3000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("300000")
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-w1")).thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(activeAuction));
        when(depositRepository.findByBidderIdAndStatus(bidderId, AuctionDepositStatus.HELD)).thenReturn(List.of());
        when(auctionRepository.findActiveWinningByBidderExcluding(bidderId, auctionId)).thenReturn(List.of());
        when(walletBalancePort.getBuyerBalance(bidderId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                new BigDecimal("3100000"), BigDecimal.ZERO, new BigDecimal("3100000"), "ACTIVE"
        ));
        when(depositService.placeDeposit(bidderId, auctionId)).thenReturn(new AuctionDepositResponse(
                UUID.randomUUID(), auctionId, bidderId, new BigDecimal("300000"),
                AuctionDepositStatus.HELD, UUID.randomUUID(), now
        ));
        BidResult expected = new BidResult(UUID.randomUUID(), auctionId, new BigDecimal("3100000"), new BigDecimal("3100000"), now);
        when(txExecutor.executeBidAttempt(any(), eq(now), eq(true))).thenReturn(expected);

        BidResult result = svc.placeBid(new PlaceBidCommand(auctionId, bidderId, new BigDecimal("3100000"), "idem-w1"));

        assertEquals(expected.bidId(), result.bidId());
        verify(depositService).placeDeposit(bidderId, auctionId);
        verify(depositService, never()).rollbackDepositOnFailedBid(any(), any());
    }

    @Test
    void walletCheck_insufficientAvailableBalance_rejectsWithoutHoldingDeposit() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction activeAuction = new Auction(
                auctionId, sellerId, AuctionStatus.ACTIVE,
                new BigDecimal("3000000"), new BigDecimal("100000"), new BigDecimal("3000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("300000")
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-low-w")).thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(activeAuction));
        when(depositRepository.findByBidderIdAndStatus(bidderId, AuctionDepositStatus.HELD)).thenReturn(List.of());
        when(auctionRepository.findActiveWinningByBidderExcluding(bidderId, auctionId)).thenReturn(List.of());
        when(walletBalancePort.getBuyerBalance(bidderId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                new BigDecimal("2500000"), BigDecimal.ZERO, new BigDecimal("2500000"), "ACTIVE"
        ));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> svc.placeBid(new PlaceBidCommand(auctionId, bidderId, new BigDecimal("3100000"), "idem-low-w")));

        assertEquals(AuctionErrorCode.INSUFFICIENT_WALLET_BALANCE, ex.getErrorCode());
        verify(depositService, never()).placeDeposit(any(), any());
        verifyNoInteractions(txExecutor);
    }

    @Test
    void walletCheck_smartExposureAcrossOtherWinningAuctions_blocksOvercommittedBidder() {
        UUID auctionId = UUID.randomUUID();
        UUID otherAuctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction targetAuction = new Auction(
                auctionId, sellerId, AuctionStatus.ACTIVE,
                new BigDecimal("3000000"), new BigDecimal("100000"), new BigDecimal("3000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("300000")
        );
        Auction otherWinningAuction = new Auction(
                otherAuctionId, sellerId, AuctionStatus.ACTIVE,
                new BigDecimal("2000000"), new BigDecimal("100000"), new BigDecimal("2000000"),
                bidderId, now.minusSeconds(120), now.plusSeconds(3600), 1,
                null, null, true, new BigDecimal("200000")
        );
        AuctionDeposit otherHeld = AuctionDeposit.create(otherAuctionId, bidderId, new BigDecimal("200000"), UUID.randomUUID(), now);

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-multi")).thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(targetAuction));
        when(depositRepository.findByBidderIdAndStatus(bidderId, AuctionDepositStatus.HELD)).thenReturn(List.of(otherHeld));
        when(auctionRepository.findActiveWinningByBidderExcluding(bidderId, auctionId)).thenReturn(List.of(otherWinningAuction));
        // Total needed = 3_100_000 (new) + (2_000_000 - 200_000) = 4_900_000; buyer only has 4_000_000 available
        when(walletBalancePort.getBuyerBalance(bidderId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                new BigDecimal("4200000"), new BigDecimal("200000"), new BigDecimal("4000000"), "ACTIVE"
        ));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> svc.placeBid(new PlaceBidCommand(auctionId, bidderId, new BigDecimal("3100000"), "idem-multi")));

        assertEquals(AuctionErrorCode.INSUFFICIENT_WALLET_BALANCE, ex.getErrorCode());
        verify(depositService, never()).placeDeposit(any(), any());
    }

    @Test
    void walletCheck_whenBidExecutionFails_rollsBackAutoDeposit() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction activeAuction = new Auction(
                auctionId, sellerId, AuctionStatus.ACTIVE,
                new BigDecimal("3000000"), new BigDecimal("100000"), new BigDecimal("3000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("300000")
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-rb")).thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(activeAuction));
        when(depositRepository.findByBidderIdAndStatus(bidderId, AuctionDepositStatus.HELD)).thenReturn(List.of());
        when(auctionRepository.findActiveWinningByBidderExcluding(bidderId, auctionId)).thenReturn(List.of());
        when(walletBalancePort.getBuyerBalance(bidderId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                new BigDecimal("4000000"), BigDecimal.ZERO, new BigDecimal("4000000"), "ACTIVE"
        ));
        when(txExecutor.executeBidAttempt(any(), eq(now), eq(true)))
                .thenThrow(new BusinessException(AuctionErrorCode.BID_TOO_LOW));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> svc.placeBid(new PlaceBidCommand(auctionId, bidderId, new BigDecimal("3100000"), "idem-rb")));

        assertEquals(AuctionErrorCode.BID_TOO_LOW, ex.getErrorCode());
        verify(depositService).placeDeposit(bidderId, auctionId);
        verify(depositService).rollbackDepositOnFailedBid(auctionId, bidderId);
    }

    @Test
    void walletCheck_whenBalanceServiceUnavailable_failsClosed() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction activeAuction = new Auction(
                auctionId, sellerId, AuctionStatus.ACTIVE,
                new BigDecimal("3000000"), new BigDecimal("100000"), new BigDecimal("3000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("300000")
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-down")).thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(activeAuction));
        when(depositRepository.findByBidderIdAndStatus(bidderId, AuctionDepositStatus.HELD)).thenReturn(List.of());
        when(auctionRepository.findActiveWinningByBidderExcluding(bidderId, auctionId)).thenReturn(List.of());
        when(walletBalancePort.getBuyerBalance(bidderId))
                .thenThrow(new BusinessException(AuctionErrorCode.WALLET_VERIFICATION_UNAVAILABLE));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> svc.placeBid(new PlaceBidCommand(auctionId, bidderId, new BigDecimal("3100000"), "idem-down")));

        assertEquals(AuctionErrorCode.WALLET_VERIFICATION_UNAVAILABLE, ex.getErrorCode());
        verify(depositService, never()).placeDeposit(any(), any());
        verifyNoInteractions(txExecutor);
    }

    @Test
    void t03_t04_sellerSelfBidAndSameAccountShop_rejectedBeforeWalletOrDepositCall() {
        UUID auctionId = UUID.randomUUID();
        UUID ownerUserId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction ownShopAuction = new Auction(
                auctionId, ownerUserId, AuctionStatus.ACTIVE,
                new BigDecimal("10000000"), new BigDecimal("500000"), new BigDecimal("10000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("1000000")
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, ownerUserId, "idem-self"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(ownShopAuction));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> svc.placeBid(new PlaceBidCommand(auctionId, ownerUserId, new BigDecimal("10500000"), "idem-self")));

        assertEquals(AuctionErrorCode.SELLER_CANNOT_BID, ex.getErrorCode());
        verifyNoInteractions(walletBalancePort, depositRepository, depositService, txExecutor);
    }

    @Test
    void t05_sellerWithFundedBuyerWallet_usesBuyerWalletAndAutoDeposits() {
        UUID auctionId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        UUID crossShopSellerBidderId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction otherSellerAuction = new Auction(
                auctionId, otherSellerId, AuctionStatus.ACTIVE,
                new BigDecimal("14000000"), new BigDecimal("500000"), new BigDecimal("14000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("1400000")
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, crossShopSellerBidderId, "idem-seller-buyer-wallet"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(otherSellerAuction));
        when(depositRepository.findByBidderIdAndStatus(crossShopSellerBidderId, AuctionDepositStatus.HELD))
                .thenReturn(List.of());
        when(auctionRepository.findActiveWinningByBidderExcluding(crossShopSellerBidderId, auctionId))
                .thenReturn(List.of());
        when(walletBalancePort.getBuyerBalance(crossShopSellerBidderId))
                .thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                        new BigDecimal("17750000"), BigDecimal.ZERO, new BigDecimal("17750000"), "ACTIVE"
                ));
        when(depositService.placeDeposit(crossShopSellerBidderId, auctionId)).thenReturn(new AuctionDepositResponse(
                UUID.randomUUID(), auctionId, crossShopSellerBidderId, new BigDecimal("1400000"),
                AuctionDepositStatus.HELD, UUID.randomUUID(), now
        ));
        BidResult expected = new BidResult(UUID.randomUUID(), auctionId, new BigDecimal("14910000"), new BigDecimal("14910000"), now);
        when(txExecutor.executeBidAttempt(any(), eq(now), eq(true))).thenReturn(expected);

        BidResult result = svc.placeBid(new PlaceBidCommand(auctionId, crossShopSellerBidderId, new BigDecimal("14910000"), "idem-seller-buyer-wallet"));

        assertEquals(expected.bidId(), result.bidId());
        verify(walletBalancePort).getBuyerBalance(crossShopSellerBidderId);
        verify(depositService).placeDeposit(crossShopSellerBidderId, auctionId);
    }

    @Test
    void t06_sellerWithEmptyBuyerWallet_rejectedWithInsufficientBalanceEvenIfSellerRole() {
        UUID auctionId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        UUID sellerBidderId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction otherSellerAuction = new Auction(
                auctionId, otherSellerId, AuctionStatus.ACTIVE,
                new BigDecimal("14000000"), new BigDecimal("500000"), new BigDecimal("14000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("1400000")
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, sellerBidderId, "idem-empty-buyer"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(otherSellerAuction));
        when(depositRepository.findByBidderIdAndStatus(sellerBidderId, AuctionDepositStatus.HELD)).thenReturn(List.of());
        when(auctionRepository.findActiveWinningByBidderExcluding(sellerBidderId, auctionId)).thenReturn(List.of());
        when(walletBalancePort.getBuyerBalance(sellerBidderId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, "ACTIVE"
        ));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> svc.placeBid(new PlaceBidCommand(auctionId, sellerBidderId, new BigDecimal("14910000"), "idem-empty-buyer")));

        assertEquals(AuctionErrorCode.INSUFFICIENT_WALLET_BALANCE, ex.getErrorCode());
        verify(walletBalancePort).getBuyerBalance(sellerBidderId);
        verify(depositService, never()).placeDeposit(any(), any());
        verifyNoInteractions(txExecutor);
    }

    @Test
    void t07_sellerWithBuyerWalletHoldsReducingAvailableBelowRequired_rejectedCorrectly() {
        UUID auctionId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        UUID sellerBidderId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction otherSellerAuction = new Auction(
                auctionId, otherSellerId, AuctionStatus.ACTIVE,
                new BigDecimal("14000000"), new BigDecimal("500000"), new BigDecimal("14000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("1400000")
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, sellerBidderId, "idem-held"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(otherSellerAuction));
        when(depositRepository.findByBidderIdAndStatus(sellerBidderId, AuctionDepositStatus.HELD)).thenReturn(List.of());
        when(auctionRepository.findActiveWinningByBidderExcluding(sellerBidderId, auctionId)).thenReturn(List.of());
        // Total balance is 17,750,000 but 5,000,000 is already held -> available = 12,750,000 < 14,910,000
        when(walletBalancePort.getBuyerBalance(sellerBidderId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                new BigDecimal("17750000"), new BigDecimal("5000000"), new BigDecimal("12750000"), "ACTIVE"
        ));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> svc.placeBid(new PlaceBidCommand(auctionId, sellerBidderId, new BigDecimal("14910000"), "idem-held")));

        assertEquals(AuctionErrorCode.INSUFFICIENT_WALLET_BALANCE, ex.getErrorCode());
        verify(depositService, never()).placeDeposit(any(), any());
        verifyNoInteractions(txExecutor);
    }

    @Test
    void t09_suspendedOrLockedBuyerWalletStatus_rejectedWithInsufficientWalletBalance() {
        UUID auctionId = UUID.randomUUID();
        UUID otherSellerId = UUID.randomUUID();
        UUID suspendedUserId = UUID.randomUUID();

        WalletBalancePort walletBalancePort = mock(WalletBalancePort.class);
        AuctionDepositRepository depositRepository = mock(AuctionDepositRepository.class);
        AuctionDepositUseCase depositService = mock(AuctionDepositUseCase.class);
        PlaceBidTxExecutor txExecutor = mock(PlaceBidTxExecutor.class);

        PlaceBidService svc = new PlaceBidService(
                auctionRepository, bidRepository, txExecutor, clock, true,
                walletBalancePort, depositRepository, depositService
        );

        Auction otherSellerAuction = new Auction(
                auctionId, otherSellerId, AuctionStatus.ACTIVE,
                new BigDecimal("14000000"), new BigDecimal("500000"), new BigDecimal("14000000"),
                null, now.minusSeconds(60), now.plusSeconds(3600), 0,
                null, null, true, new BigDecimal("1400000")
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, suspendedUserId, "idem-locked"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(otherSellerAuction));
        when(depositRepository.findByBidderIdAndStatus(suspendedUserId, AuctionDepositStatus.HELD)).thenReturn(List.of());
        when(auctionRepository.findActiveWinningByBidderExcluding(suspendedUserId, auctionId)).thenReturn(List.of());
        when(walletBalancePort.getBuyerBalance(suspendedUserId)).thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                new BigDecimal("50000000"), BigDecimal.ZERO, new BigDecimal("50000000"), "LOCKED"
        ));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> svc.placeBid(new PlaceBidCommand(auctionId, suspendedUserId, new BigDecimal("14910000"), "idem-locked")));

        assertEquals(AuctionErrorCode.INSUFFICIENT_WALLET_BALANCE, ex.getErrorCode());
        verify(depositService, never()).placeDeposit(any(), any());
        verifyNoInteractions(txExecutor);
    }

    @Test
    void placeBid_evictsAuctionRoomCacheOnSuccess() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();

        AuctionRoomCache roomCache = mock(AuctionRoomCache.class);
        PlaceBidTxExecutor txExecutor = new PlaceBidTxExecutor(auctionRepository, bidRepository, highestBidCache, eventPublisher);
        txExecutor.setRoomCache(roomCache);
        PlaceBidService svc = new PlaceBidService(auctionRepository, bidRepository, txExecutor, clock, true);

        Auction active = new Auction(
                auctionId, sellerId, AuctionStatus.ACTIVE,
                new BigDecimal("100"), new BigDecimal("10"), new BigDecimal("100"),
                null, now.minusSeconds(600), now.plusSeconds(3600), 0
        );

        when(bidRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-cache-evict"))
                .thenReturn(Optional.empty());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(active));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bidRepository.save(any(Bid.class))).thenAnswer(inv -> inv.getArgument(0));

        BidResult result = svc.placeBid(new PlaceBidCommand(auctionId, bidderId, new BigDecimal("110"), "idem-cache-evict"));

        assertNotNull(result);
        assertEquals(new BigDecimal("110"), result.currentPrice());
        verify(highestBidCache).put(auctionId, new BigDecimal("110"), bidderId);
        verify(roomCache).evict(auctionId);
    }
}
