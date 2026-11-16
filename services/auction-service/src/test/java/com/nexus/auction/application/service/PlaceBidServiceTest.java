package com.nexus.auction.application.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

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
}
