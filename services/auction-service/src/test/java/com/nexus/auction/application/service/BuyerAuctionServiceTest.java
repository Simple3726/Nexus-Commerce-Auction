package com.nexus.auction.application.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.nexus.auction.application.dto.AuctionRoomPublicSnapshot;
import com.nexus.auction.application.dto.AuctionSettlementResponse;
import com.nexus.auction.application.dto.BuyerAuctionDetailResponse;
import com.nexus.auction.application.dto.BuyerAuctionSummaryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.application.port.out.SellerProfilePort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

@ExtendWith(MockitoExtension.class)
class BuyerAuctionServiceTest {

    private final Instant now = Instant.parse("2026-11-08T12:00:00Z");
    private final Clock clock = Clock.fixed(now, ZoneOffset.UTC);

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private BidRepository bidRepository;

    private BuyerAuctionService buyerAuctionService;

    @BeforeEach
    void setUp() {
        buyerAuctionService = new BuyerAuctionService(auctionRepository, bidRepository, clock);
    }

    private Auction createSampleAuction(UUID id, VisibilityType visibility, AuctionStatus status, UUID sellerId, List<UUID> allowedBidders) {
        return new Auction(
                id,
                UUID.randomUUID(),
                UUID.randomUUID(),
                sellerId,
                "Sample Product",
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
                status,
                null, null, null, null,
                null, null, null, null, null,
                null, 0, now.minusSeconds(7200), now,
                allowedBidders
        );
    }

    @Test
    void listDiscoveryAuctions_defaultParams_returnsMappedPageResponse() {
        UUID id = UUID.randomUUID();
        Auction auction = createSampleAuction(id, VisibilityType.PUBLIC, AuctionStatus.ACTIVE, UUID.randomUUID(), List.of());
        Page<Auction> paged = new PageImpl<>(List.of(auction), PageRequest.of(0, 12), 1);

        when(auctionRepository.findDiscoveryAuctions(any(), eq(true), isNull(), isNull(), eq(false), any()))
                .thenReturn(paged);

        PageResponse<BuyerAuctionSummaryResponse> result = buyerAuctionService.listDiscoveryAuctions(
                null, null, null, null, false, 0, 12
        );

        assertNotNull(result);
        assertEquals(1, result.items().size());
        assertEquals("Sample Product", result.items().get(0).productName());
        assertEquals(3600L, result.items().get(0).endsInSeconds());
    }

    @Test
    void listDiscoveryAuctions_withStatusFilterAndSort_resolvesCorrectly() {
        when(auctionRepository.findDiscoveryAuctions(any(), eq(true), eq("Rolex"), any(), eq(false), any()))
                .thenReturn(Page.empty());

        PageResponse<BuyerAuctionSummaryResponse> result = buyerAuctionService.listDiscoveryAuctions(
                "LIVE", "Rolex", "PRICE_HIGH", UUID.randomUUID(), false, 0, 10
        );

        assertNotNull(result);
        verify(auctionRepository).findDiscoveryAuctions(
                eq(List.of(AuctionStatus.ACTIVE)), eq(true), eq("Rolex"), any(), eq(false), any()
        );
    }

    @Test
    void listDiscoveryAuctions_invalidStatus_throws400() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                buyerAuctionService.listDiscoveryAuctions("INVALID_STATUS", null, null, null, false, 0, 10)
        );
        assertEquals("COMMON_VALIDATION", ex.getErrorCode().code());
    }

    @Test
    void listDiscoveryAuctions_invalidSort_throws400() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                buyerAuctionService.listDiscoveryAuctions(null, null, "INVALID_SORT", null, false, 0, 10)
        );
        assertEquals("COMMON_VALIDATION", ex.getErrorCode().code());
    }

    @Test
    void getAuctionDetail_publicAuction_returnsDetailWithRecentBids() {
        UUID auctionId = UUID.randomUUID();
        UUID viewerId = UUID.randomUUID();
        Auction auction = createSampleAuction(auctionId, VisibilityType.PUBLIC, AuctionStatus.ACTIVE, UUID.randomUUID(), List.of());

        Bid recentBid = new Bid(UUID.randomUUID(), auctionId, viewerId, new BigDecimal("1200000"), BidStatus.WINNING, "k1", "V***R #1234", now);

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(new PageImpl<>(List.of(recentBid)));
        when(bidRepository.existsByAuctionIdAndBidderId(auctionId, viewerId)).thenReturn(true);

        BuyerAuctionDetailResponse detail = buyerAuctionService.getAuctionDetail(auctionId, viewerId, false);

        assertNotNull(detail);
        assertEquals(auctionId, detail.id());
        assertTrue(detail.isParticipating());
        assertEquals(1, detail.recentBids().size());
        assertTrue(detail.recentBids().get(0).isMine());
    }

    @Test
    void getAuctionDetail_restrictedAuction_unauthorizedViewer_throws404() {
        UUID auctionId = UUID.randomUUID();
        UUID allowedBidder = UUID.randomUUID();
        UUID stranger = UUID.randomUUID();

        Auction auction = createSampleAuction(auctionId, VisibilityType.RESTRICTED, AuctionStatus.ACTIVE, UUID.randomUUID(), List.of(allowedBidder));
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        // Guest (viewerId == null) -> 404
        BusinessException exGuest = assertThrows(BusinessException.class, () ->
                buyerAuctionService.getAuctionDetail(auctionId, null, false)
        );
        assertEquals(AuctionErrorCode.AUCTION_NOT_FOUND, exGuest.getErrorCode());

        // Stranger buyer -> 404
        BusinessException exStranger = assertThrows(BusinessException.class, () ->
                buyerAuctionService.getAuctionDetail(auctionId, stranger, false)
        );
        assertEquals(AuctionErrorCode.AUCTION_NOT_FOUND, exStranger.getErrorCode());
    }

    @Test
    void getAuctionDetailBySlug_resolvesSlugAndEnforcesAccess() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = createSampleAuction(auctionId, VisibilityType.PUBLIC, AuctionStatus.ACTIVE, UUID.randomUUID(), List.of());
        auction.setSlug("dong-ho-christopher-ward-c60");

        when(auctionRepository.findIdBySlug("dong-ho-christopher-ward-c60")).thenReturn(Optional.of(auctionId));
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(Page.empty());

        BuyerAuctionDetailResponse detail = buyerAuctionService.getAuctionDetailBySlug("Dong-Ho-Christopher-Ward-C60", null, false);
        assertNotNull(detail);
        assertEquals(auctionId, detail.id());
        assertEquals("dong-ho-christopher-ward-c60", detail.slug());

        when(auctionRepository.findIdBySlug("missing-slug")).thenReturn(Optional.empty());
        when(auctionRepository.findBySlug("missing-slug")).thenReturn(Optional.empty());
        BusinessException notFound = assertThrows(BusinessException.class, () ->
                buyerAuctionService.getAuctionDetailBySlug("missing-slug", null, false)
        );
        assertEquals(AuctionErrorCode.AUCTION_NOT_FOUND, notFound.getErrorCode());
    }

    @Test
    void getAuctionDetail_restrictedAuction_vipViewer_succeeds() {
        UUID auctionId = UUID.randomUUID();
        UUID vipBidder = UUID.randomUUID();

        Auction auction = createSampleAuction(auctionId, VisibilityType.RESTRICTED, AuctionStatus.ACTIVE, UUID.randomUUID(), List.of(vipBidder));
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(Page.empty());
        when(bidRepository.existsByAuctionIdAndBidderId(auctionId, vipBidder)).thenReturn(false);

        BuyerAuctionDetailResponse detail = buyerAuctionService.getAuctionDetail(auctionId, vipBidder, false);

        assertNotNull(detail);
        assertEquals(VisibilityType.RESTRICTED, detail.visibility());
        assertFalse(detail.isParticipating());
    }

    @Test
    void getAuctionSettlement_activeAuction_throws409NotSettled() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = createSampleAuction(auctionId, VisibilityType.PUBLIC, AuctionStatus.ACTIVE, UUID.randomUUID(), List.of());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                buyerAuctionService.getAuctionSettlement(auctionId, null, false)
        );
        assertEquals(AuctionErrorCode.AUCTION_NOT_SETTLED, ex.getErrorCode());
    }

    @Test
    void getAuctionSettlement_failedOrCancelledAuction_throws422Unavailable() {
        UUID auctionId = UUID.randomUUID();
        Auction failedAuction = createSampleAuction(auctionId, VisibilityType.PUBLIC, AuctionStatus.FAILED, UUID.randomUUID(), List.of());
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(failedAuction));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                buyerAuctionService.getAuctionSettlement(auctionId, null, false)
        );
        assertEquals(AuctionErrorCode.AUCTION_SETTLEMENT_UNAVAILABLE, ex.getErrorCode());
    }

    @Test
    void getAuctionSettlement_settledAuction_winnerSeesPrivateInfo() {
        UUID auctionId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        Auction settled = new Auction(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), sellerId,
                "Rolex Winner", "http://image.png", new BigDecimal("1000"), new BigDecimal("100"),
                VisibilityType.PUBLIC, new BigDecimal("2000"), winnerId, 5,
                now.minusSeconds(7200), now.minusSeconds(3600), now.minusSeconds(3600), 0, 2,
                AuctionStatus.SETTLED, null, null, null, null,
                winnerId, new BigDecimal("2000"), now.minusSeconds(3600), now.plusSeconds(82800), PaymentStatus.PENDING,
                null, 1, now.minusSeconds(7200), now, List.of()
        );
        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(settled));

        // Winner calling
        AuctionSettlementResponse resWinner = buyerAuctionService.getAuctionSettlement(auctionId, winnerId, false);
        assertTrue(resWinner.isWinner());
        assertEquals(winnerId, resWinner.winnerId());
        assertNotNull(resWinner.paymentDeadlineAt());

        // Guest calling (viewerId == null) -> winnerId and paymentDeadlineAt hidden
        AuctionSettlementResponse resGuest = buyerAuctionService.getAuctionSettlement(auctionId, null, false);
        assertFalse(resGuest.isWinner());
        assertNull(resGuest.winnerId());
        assertNull(resGuest.paymentDeadlineAt());
        assertNotNull(resGuest.maskedWinnerName());
    }

    @Test
    void getAuctionDetail_returnsRealUniqueBidderCountAndStableViewerCount() {
        UUID auctionId = UUID.randomUUID();
        UUID viewer1 = UUID.randomUUID();
        UUID viewer2 = UUID.randomUUID();
        Auction auction = createSampleAuction(auctionId, VisibilityType.PUBLIC, AuctionStatus.ACTIVE, UUID.randomUUID(), List.of());

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(Page.empty());
        when(bidRepository.existsByAuctionIdAndBidderId(eq(auctionId), any())).thenReturn(false);
        when(bidRepository.countDistinctBiddersByAuctionId(auctionId)).thenReturn(2L);

        BuyerAuctionDetailResponse firstView = buyerAuctionService.getAuctionDetail(auctionId, viewer1, false);
        assertEquals(2, firstView.uniqueBidderCount());
        assertEquals(2, firstView.bidderCount());
        assertEquals(2, firstView.viewCount());

        // Polling repeatedly by the same viewer does not inflate viewCount
        BuyerAuctionDetailResponse repeatedPoll = buyerAuctionService.getAuctionDetail(auctionId, viewer1, false);
        assertEquals(2, repeatedPoll.viewCount());

        // Third distinct viewer joining increases viewCount to 3 (while uniqueBidderCount remains 2)
        buyerAuctionService.getAuctionDetail(auctionId, viewer2, false);
        BuyerAuctionDetailResponse thirdViewer = buyerAuctionService.getAuctionDetail(auctionId, UUID.randomUUID(), false);
        assertEquals(2, thirdViewer.uniqueBidderCount());
        assertEquals(3, thirdViewer.viewCount());
    }

    @Test
    void getAuctionDetail_twentyViewersWithinTtl_hitsCacheAndQueriesDatabaseOnlyOnce() {
        UUID auctionId = UUID.randomUUID();
        UUID leadingBidder = UUID.randomUUID();
        Auction auction = new Auction(
                auctionId, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Patek Philippe", "http://image.png",
                new BigDecimal("1000000"), new BigDecimal("50000"),
                VisibilityType.PUBLIC, new BigDecimal("1200000"), leadingBidder, 1,
                now.minusSeconds(3600), now.plusSeconds(3600), now.plusSeconds(3600),
                0, 2, AuctionStatus.ACTIVE,
                null, null, null, null, null, null, null, null, null,
                null, 0, now.minusSeconds(7200), now, List.of()
        );
        Bid leadingBid = new Bid(UUID.randomUUID(), auctionId, leadingBidder, new BigDecimal("1200000"), BidStatus.WINNING, "k1", "L***D #0001", now);

        java.util.concurrent.atomic.AtomicReference<AuctionRoomPublicSnapshot> store = new java.util.concurrent.atomic.AtomicReference<>();
        AuctionRoomCache inMemoryCache = mock(AuctionRoomCache.class);
        when(inMemoryCache.getPublicSnapshot(auctionId)).thenAnswer(inv -> Optional.ofNullable(store.get()));
        doAnswer(inv -> {
            store.set(inv.getArgument(1));
            return null;
        }).when(inMemoryCache).putPublicSnapshot(eq(auctionId), any(AuctionRoomPublicSnapshot.class));
        buyerAuctionService.setRoomCache(inMemoryCache);

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(new PageImpl<>(List.of(leadingBid)));
        when(bidRepository.countDistinctBiddersByAuctionId(auctionId)).thenReturn(1L);

        // 20 viewers polling within TTL window (including leading bidder, guests, and other buyers)
        BuyerAuctionDetailResponse guestFirst = buyerAuctionService.getAuctionDetail(auctionId, null, false);
        assertFalse(guestFirst.isLeading());
        assertFalse(guestFirst.isParticipating());

        BuyerAuctionDetailResponse leaderView = buyerAuctionService.getAuctionDetail(auctionId, leadingBidder, false);
        assertTrue(leaderView.isLeading());
        assertTrue(leaderView.isParticipating());
        assertTrue(leaderView.recentBids().get(0).isMine());

        for (int i = 0; i < 18; i++) {
            BuyerAuctionDetailResponse otherView = buyerAuctionService.getAuctionDetail(auctionId, UUID.randomUUID(), false);
            assertFalse(otherView.isLeading());
            assertFalse(otherView.isParticipating());
            assertFalse(otherView.recentBids().get(0).isMine());
        }

        // DB queried only ONCE across all 20 requests!
        verify(auctionRepository, times(1)).findById(auctionId);
        verify(bidRepository, times(1)).findByAuctionIdPaged(eq(auctionId), any());
        verify(bidRepository, times(1)).countDistinctBiddersByAuctionId(auctionId);
        verify(bidRepository, never()).existsByAuctionIdAndBidderId(any(), any());
    }

    @Test
    void getAuctionDetail_whenRedisCacheFails_fallsBackSafelyToDatabase() {
        UUID auctionId = UUID.randomUUID();
        UUID viewerId = UUID.randomUUID();
        Auction auction = createSampleAuction(auctionId, VisibilityType.PUBLIC, AuctionStatus.ACTIVE, UUID.randomUUID(), List.of());

        AuctionRoomCache failingCache = mock(AuctionRoomCache.class);
        when(failingCache.getPublicSnapshot(auctionId)).thenThrow(new RuntimeException("Redis connection refused"));
        doThrow(new RuntimeException("Redis connection refused")).when(failingCache).putPublicSnapshot(eq(auctionId), any());
        buyerAuctionService.setRoomCache(failingCache);

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(Page.empty());
        when(bidRepository.existsByAuctionIdAndBidderId(auctionId, viewerId)).thenReturn(false);

        BuyerAuctionDetailResponse response = buyerAuctionService.getAuctionDetail(auctionId, viewerId, false);

        assertNotNull(response);
        assertEquals(auctionId, response.id());
        assertEquals("Sample Product", response.productName());
        verify(auctionRepository, times(1)).findById(auctionId);
    }

    @Test
    void getAuctionDetail_exposesFullProductAndSellerSnapshots_andFallsBackForLegacyAuctions() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID storeId = UUID.randomUUID();
        Auction auction = createSampleAuction(auctionId, VisibilityType.PUBLIC, AuctionStatus.ACTIVE, sellerId, List.of());
        auction.applyProductSellerSnapshot(
                "Mô tả chi tiết sản phẩm đấu giá",
                "NEW",
                "Đồng hồ cổ điển",
                "VINTAGE-CHRONO-01",
                "Rose Gold 38mm",
                List.of("http://image.png", "http://image-2.png"),
                "Chrono Heritage Store",
                "http://avatar.png",
                storeId
        );

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(bidRepository.findByAuctionIdPaged(eq(auctionId), any())).thenReturn(Page.empty());

        BuyerAuctionDetailResponse detail = buyerAuctionService.getAuctionDetail(auctionId, null, false);
        assertEquals("Mô tả chi tiết sản phẩm đấu giá", detail.description());
        assertEquals("NEW", detail.productCondition());
        assertEquals("Đồng hồ cổ điển", detail.category());
        assertEquals("VINTAGE-CHRONO-01", detail.skuCode());
        assertEquals("Rose Gold 38mm", detail.variantName());
        assertEquals(List.of("http://image.png", "http://image-2.png"), detail.images());
        assertNotNull(detail.seller());
        assertEquals(sellerId, detail.seller().id());
        assertEquals(storeId, detail.seller().storeId());
        assertEquals("Chrono Heritage Store", detail.seller().name());
        assertEquals("http://avatar.png", detail.seller().avatar());

        // Legacy auction without seller snapshot falls back best-effort to SellerProfilePort
        UUID legacyAuctionId = UUID.randomUUID();
        Auction legacyAuction = createSampleAuction(legacyAuctionId, VisibilityType.PUBLIC, AuctionStatus.ACTIVE, sellerId, List.of());
        SellerProfilePort sellerProfilePort = mock(SellerProfilePort.class);
        when(sellerProfilePort.getSellerNamesByIds(List.of(sellerId)))
                .thenReturn(java.util.Map.of(sellerId, "Legacy Seller Display"));
        buyerAuctionService.setSellerProfilePort(sellerProfilePort);

        when(auctionRepository.findById(legacyAuctionId)).thenReturn(Optional.of(legacyAuction));
        when(bidRepository.findByAuctionIdPaged(eq(legacyAuctionId), any())).thenReturn(Page.empty());

        BuyerAuctionDetailResponse legacyDetail = buyerAuctionService.getAuctionDetail(legacyAuctionId, null, false);
        assertEquals(List.of("http://image.png"), legacyDetail.images());
        assertNotNull(legacyDetail.seller());
        assertEquals("Legacy Seller Display", legacyDetail.seller().name());
    }
}

