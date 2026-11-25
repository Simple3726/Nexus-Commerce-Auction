package com.nexus.auction.application.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.nexus.auction.application.dto.AuctionBidsPageSnapshot;
import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.UserBidItemResponse;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

@ExtendWith(MockitoExtension.class)
class BuyerBidServiceTest {

    private final Instant now = Instant.parse("2026-11-08T12:00:00Z");

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private BidRepository bidRepository;

    private BuyerBidService buyerBidService;

    @BeforeEach
    void setUp() {
        buyerBidService = new BuyerBidService(auctionRepository, bidRepository);
    }

    private Auction createAuction(UUID id, VisibilityType visibility, List<UUID> allowedBidders) {
        return new Auction(
                id,
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Rolex Watch",
                "http://image.png",
                new BigDecimal("1000000"),
                new BigDecimal("50000"),
                visibility,
                new BigDecimal("1200000"),
                UUID.randomUUID(),
                3,
                now.minusSeconds(3600),
                now.plusSeconds(3600),
                now.plusSeconds(3600),
                0,
                2,
                AuctionStatus.ACTIVE,
                null, null, null, null,
                null, null, null, null, null,
                null, 0, now.minusSeconds(7200), now,
                allowedBidders
        );
    }

    @Test
    void getAuctionBidHistory_asGuest_returnsMaskedBidderAndIsMineFalse() {
        UUID auctionId = UUID.randomUUID();
        UUID bidderA = UUID.randomUUID();
        UUID bidderB = UUID.randomUUID();

        Auction auction = createAuction(auctionId, VisibilityType.PUBLIC, List.of());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        Bid bid1 = new Bid(UUID.randomUUID(), auctionId, bidderA, new BigDecimal("1200000"), BidStatus.WINNING, "k1", "A***A #0001", now);
        Bid bid2 = new Bid(UUID.randomUUID(), auctionId, bidderB, new BigDecimal("1100000"), BidStatus.OUTBID, "k2", "B***B #0002", now.minusSeconds(60));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(new PageImpl<>(List.of(bid1, bid2)));

        PageResponse<BidHistoryItemResponse> response = buyerBidService.getAuctionBidHistory(
                auctionId, null, false, null, 0, 20
        );

        assertNotNull(response);
        assertEquals(2, response.items().size());
        assertFalse(response.items().get(0).isMine());
        assertFalse(response.items().get(1).isMine());
        assertTrue(response.items().get(0).isWinning());
        assertFalse(response.items().get(1).isWinning());
        assertEquals("A***A #0001", response.items().get(0).maskedBidderName());
    }

    @Test
    void getAuctionBidHistory_asBuyer_marksOwnBidIsMineTrue() {
        UUID auctionId = UUID.randomUUID();
        UUID myId = UUID.randomUUID();
        UUID otherId = UUID.randomUUID();

        Auction auction = createAuction(auctionId, VisibilityType.PUBLIC, List.of());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        Bid otherBid = new Bid(UUID.randomUUID(), auctionId, otherId, new BigDecimal("1200000"), BidStatus.WINNING, "k1", "O***R #0001", now);
        Bid myBid = new Bid(UUID.randomUUID(), auctionId, myId, new BigDecimal("1100000"), BidStatus.OUTBID, "k2", "M***E #0002", now.minusSeconds(60));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(new PageImpl<>(List.of(otherBid, myBid)));

        PageResponse<BidHistoryItemResponse> response = buyerBidService.getAuctionBidHistory(
                auctionId, myId, false, "TIME_DESC", 0, 20
        );

        assertNotNull(response);
        assertEquals(2, response.items().size());
        assertFalse(response.items().get(0).isMine());
        assertTrue(response.items().get(1).isMine());
    }

    @Test
    void getAuctionBidHistory_restrictedAuction_unauthorizedThrows404() {
        UUID auctionId = UUID.randomUUID();
        UUID vip = UUID.randomUUID();
        UUID stranger = UUID.randomUUID();

        Auction auction = createAuction(auctionId, VisibilityType.RESTRICTED, List.of(vip));
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        // Guest
        BusinessException exGuest = assertThrows(BusinessException.class, () ->
                buyerBidService.getAuctionBidHistory(auctionId, null, false, null, 0, 20)
        );
        assertEquals(AuctionErrorCode.AUCTION_NOT_FOUND, exGuest.getErrorCode());

        // Stranger
        BusinessException exStranger = assertThrows(BusinessException.class, () ->
                buyerBidService.getAuctionBidHistory(auctionId, stranger, false, null, 0, 20)
        );
        assertEquals(AuctionErrorCode.AUCTION_NOT_FOUND, exStranger.getErrorCode());
    }

    @Test
    void getUserBids_mapsAuctionDetailsAndAvoidsNPlusOne() {
        UUID myId = UUID.randomUUID();
        UUID auction1Id = UUID.randomUUID();
        UUID auction2Id = UUID.randomUUID();

        Bid bid1 = new Bid(UUID.randomUUID(), auction1Id, myId, new BigDecimal("500000"), BidStatus.WINNING, "k1", null, now);
        Bid bid2 = new Bid(UUID.randomUUID(), auction2Id, myId, new BigDecimal("800000"), BidStatus.OUTBID, "k2", null, now.minusSeconds(30));

        when(bidRepository.findByBidderIdPaged(eq(myId), eq(BidStatus.WINNING), any()))
                .thenReturn(new PageImpl<>(List.of(bid1, bid2)));

        Auction a1 = createAuction(auction1Id, VisibilityType.PUBLIC, List.of());
        Auction a2 = createAuction(auction2Id, VisibilityType.PUBLIC, List.of());
        when(auctionRepository.findAllByIds(Set.of(auction1Id, auction2Id))).thenReturn(List.of(a1, a2));

        PageResponse<UserBidItemResponse> response = buyerBidService.getUserBids(myId, BidStatus.WINNING, 0, 10);

        assertNotNull(response);
        assertEquals(2, response.items().size());
        assertTrue(response.items().get(0).isMine());
        assertEquals("Rolex Watch", response.items().get(0).productName());
        assertTrue(response.items().get(0).isWinning());
        assertFalse(response.items().get(1).isWinning());

        verify(auctionRepository, times(1)).findAllByIds(any());
    }

    @Test
    void getUserBids_nullBidderId_throwsNullPointerException() {
        assertThrows(NullPointerException.class, () -> buyerBidService.getUserBids(null, null, 0, 10));
    }

    @Test
    void getAuctionBidHistory_usesShortTtlCacheAndComputesIsMinePerViewer() {
        UUID auctionId = UUID.randomUUID();
        UUID bidderA = UUID.randomUUID();
        UUID bidderB = UUID.randomUUID();

        Auction auction = createAuction(auctionId, VisibilityType.PUBLIC, List.of());
        Bid bid1 = new Bid(UUID.randomUUID(), auctionId, bidderA, new BigDecimal("1200000"), BidStatus.WINNING, "k1", "A***A #0001", now);
        Bid bid2 = new Bid(UUID.randomUUID(), auctionId, bidderB, new BigDecimal("1100000"), BidStatus.OUTBID, "k2", "B***B #0002", now.minusSeconds(60));

        java.util.concurrent.atomic.AtomicReference<AuctionBidsPageSnapshot> cached = new java.util.concurrent.atomic.AtomicReference<>();
        AuctionRoomCache roomCache = mock(AuctionRoomCache.class);
        when(roomCache.getBidsPage(auctionId, "AMOUNT_DESC", 0, 20)).thenAnswer(inv -> Optional.ofNullable(cached.get()));
        doAnswer(inv -> {
            cached.set(inv.getArgument(4));
            return null;
        }).when(roomCache).putBidsPage(eq(auctionId), eq("AMOUNT_DESC"), eq(0), eq(20), any());
        buyerBidService.setRoomCache(roomCache);

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(new PageImpl<>(List.of(bid1, bid2)));

        PageResponse<BidHistoryItemResponse> viewA = buyerBidService.getAuctionBidHistory(auctionId, bidderA, false, null, 0, 20);
        PageResponse<BidHistoryItemResponse> viewB = buyerBidService.getAuctionBidHistory(auctionId, bidderB, false, null, 0, 20);
        PageResponse<BidHistoryItemResponse> viewGuest = buyerBidService.getAuctionBidHistory(auctionId, null, false, null, 0, 20);

        assertTrue(viewA.items().get(0).isMine());
        assertFalse(viewA.items().get(1).isMine());
        assertFalse(viewB.items().get(0).isMine());
        assertTrue(viewB.items().get(1).isMine());
        assertFalse(viewGuest.items().get(0).isMine());
        assertFalse(viewGuest.items().get(1).isMine());

        verify(auctionRepository, times(1)).findById(auctionId);
        verify(bidRepository, times(1)).findByAuctionIdPaged(eq(auctionId), any());
    }
}

