package com.nexus.auction.application.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.nexus.auction.application.dto.AdminAuctionSummaryDto;
import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.out.AuctionRealtimePublisher;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.CatalogOwnershipPort;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.application.port.out.InventoryReservationPort;
import com.nexus.auction.application.port.out.SellerProfilePort;
import com.nexus.auction.domain.event.AuctionCancelled;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

@ExtendWith(MockitoExtension.class)
class AdminAuctionServiceTest {

    private final Instant now = Instant.parse("2026-11-09T10:00:00Z");
    private final Clock clock = Clock.fixed(now, ZoneOffset.UTC);

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private InventoryReservationPort inventoryPort;

    @Mock
    private DomainEventPublisher eventPublisher;

    @Mock
    private AuctionRealtimePublisher realtimePublisher;

    @Mock
    private AuctionRoomCache roomCache;

    @Mock
    private CatalogOwnershipPort catalogPort;

    @Mock
    private SellerProfilePort sellerProfilePort;

    private AdminAuctionService service;

    private final UUID adminId = UUID.randomUUID();
    private final UUID sellerId = UUID.randomUUID();
    private final UUID productId = UUID.randomUUID();
    private final UUID skuId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new AdminAuctionService(auctionRepository, inventoryPort, eventPublisher, clock);
        service.setRealtimePublisher(realtimePublisher);
        service.setRoomCache(roomCache);
    }

    @Test
    @DisplayName("Admin lấy danh sách toàn bộ phiên đấu giá kèm bộ lọc")
    void listAdminAuctions_returnsAllAuctionsWithFilters() {
        Auction auction = Auction.create(
                UUID.randomUUID(),
                productId,
                skuId,
                sellerId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.RESTRICTED,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(5)),
                List.of(UUID.randomUUID()),
                false,
                0,
                now
        );

        when(auctionRepository.findByAdminWithFilters(eq(AuctionStatus.SCHEDULED), eq(sellerId), eq(VisibilityType.RESTRICTED), eq("Watch"), any()))
                .thenReturn(new PageImpl<>(List.of(auction), PageRequest.of(0, 10), 1));

        PageResponse<AuctionResponse> res = service.listAdminAuctions(
                AuctionStatus.SCHEDULED,
                sellerId,
                VisibilityType.RESTRICTED,
                "Watch",
                PageRequest.of(0, 10)
        );

        assertNotNull(res);
        assertEquals(1, res.totalElements());
        assertEquals(VisibilityType.RESTRICTED, res.items().get(0).visibility());
    }

    @Test
    @DisplayName("UC-AUC-06: Admin force-cancel thành công khi phiên đang ACTIVE, ghi nhận Audit và nhả kho")
    void forceCancelAuction_success_whenActive() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Rolex Submariner",
                "https://image.url",
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.minus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(5)),
                2,
                "RES-ADMIN-CANCEL",
                null,
                false,
                0,
                60L,
                168L,
                5,
                now
        );
        auction.activate(now);

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionResponse response = service.forceCancelAuction(adminId, auctionId, "Vi phạm bản quyền nhãn hiệu");

        assertNotNull(response);
        assertEquals(AuctionStatus.CANCELLED, response.status());
        assertEquals("Vi phạm bản quyền nhãn hiệu", response.cancelReason());
        assertEquals(adminId, response.cancelledBy());
        assertTrue(response.cancelledByAdmin());

        // Xác thực nhả kho và phát sự kiện hủy qua Outbox
        verify(inventoryPort).releaseReservation(eq("RES-ADMIN-CANCEL"), eq(skuId), eq(auctionId), contains("Vi phạm"));
        verify(eventPublisher).publish(eq("Auction"), eq(auctionId.toString()), eq(AuctionCancelled.TYPE), any());
        verify(roomCache).evict(auctionId);
        org.mockito.ArgumentCaptor<AuctionRealtimeUpdate> wsCaptor = org.mockito.ArgumentCaptor.forClass(AuctionRealtimeUpdate.class);
        verify(realtimePublisher).publishAuctionUpdate(wsCaptor.capture());
        assertEquals("AUCTION_CANCELLED", wsCaptor.getValue().type());
        assertEquals("CANCELLED", wsCaptor.getValue().status());
        assertEquals(auctionId, wsCaptor.getValue().auctionId());
        assertEquals(0L, wsCaptor.getValue().endsInSeconds());
    }

    @Test
    @DisplayName("Admin force-cancel thành công khi phiên đang ở trạng thái SETTLED")
    void forceCancelAuction_success_whenSettled() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Rolex Submariner",
                "https://image.url",
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.minus(Duration.ofHours(10)),
                now.minus(Duration.ofHours(1)),
                2,
                "RES-SETTLED-01",
                null,
                false,
                0,
                60L,
                168L,
                5,
                now
        );
        auction.activate(now.minus(Duration.ofHours(10)));
        auction.placeBid(UUID.randomUUID(), new BigDecimal("12000000"), now.minus(Duration.ofHours(2)));
        auction.settle(now.minus(Duration.ofHours(1)));

        assertEquals(AuctionStatus.SETTLED, auction.getStatus());

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionResponse response = service.forceCancelAuction(adminId, auctionId, "Phát hiện gian lận thông thầu");

        assertNotNull(response);
        assertEquals(AuctionStatus.CANCELLED, response.status());
        assertTrue(response.cancelledByAdmin());
        verify(inventoryPort).releaseReservation(eq("RES-SETTLED-01"), eq(skuId), eq(auctionId), any());
    }

    @Test
    @DisplayName("Admin không thể buộc hủy phiên đã hoàn tất thanh toán (COMPLETED) (Rule E7)")
    void forceCancelAuction_fails_whenCompleted() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.minus(Duration.ofHours(10)),
                now.minus(Duration.ofHours(1)),
                null,
                false,
                0,
                now
        );
        auction.activate(now.minus(Duration.ofHours(10)));
        auction.placeBid(UUID.randomUUID(), new BigDecimal("12000000"), now.minus(Duration.ofHours(2)));
        auction.settle(now.minus(Duration.ofHours(1)));
        auction.markCompleted(now);

        assertEquals(AuctionStatus.COMPLETED, auction.getStatus());

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.forceCancelAuction(adminId, auctionId, "Hủy phiên hoàn tất"));
        assertEquals(AuctionErrorCode.CANNOT_FORCE_CANCEL_COMPLETED_AUCTION, ex.getErrorCode());
        verifyNoInteractions(inventoryPort);
    }

    @Test
    @DisplayName("Admin force-cancel thất bại khi lý do hủy rỗng")
    void forceCancelAuction_fails_whenBlankReason() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(5)),
                null,
                false,
                0,
                now
        );

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        assertThrows(BusinessException.class,
                () -> service.forceCancelAuction(adminId, auctionId, "   "));
    }

    @Test
    @DisplayName("listAdminAuctions: batch-enriches skuCode, sellerName, preserves persisted snapshot, falls back when blank, and computes DB summary")
    void listAdminAuctions_enrichesBatchAndComputesSummary() {
        service.setCatalogPort(catalogPort);
        service.setSellerProfilePort(sellerProfilePort);

        UUID sku1 = UUID.randomUUID();
        UUID sku2 = UUID.randomUUID();
        UUID seller2 = UUID.randomUUID();

        Auction persistedWithSnapshot = Auction.create(
                UUID.randomUUID(), productId, sku1, sellerId,
                "Original Rolex Snapshot", "https://cdn.nexus.com/orig.jpg",
                new BigDecimal("10000000"), new BigDecimal("500000"),
                VisibilityType.PUBLIC, now.minus(Duration.ofHours(1)), now.plus(Duration.ofHours(5)),
                2, "RES-1", null, false, 0, 60L, 168L, 5, now
        );
        persistedWithSnapshot.activate(now);

        Auction missingSnapshot = Auction.create(
                UUID.randomUUID(), UUID.randomUUID(), sku2, seller2,
                null, null,
                new BigDecimal("5000000"), new BigDecimal("250000"),
                VisibilityType.PUBLIC, now.plus(Duration.ofHours(1)), now.plus(Duration.ofHours(6)),
                2, "RES-2", null, false, 0, 60L, 168L, 5, now
        );

        when(auctionRepository.findByAdminWithFilters(any(), any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(persistedWithSnapshot, missingSnapshot), PageRequest.of(0, 10), 2));
        when(catalogPort.getSnapshotsBySkuIds(any())).thenReturn(Map.of(
                sku1, new CatalogOwnershipPort.SkuProductSnapshot(productId, sku1, "Renamed Rolex In Catalog", "https://cdn.nexus.com/new.jpg", true, "ROLEX-SUB-01"),
                sku2, new CatalogOwnershipPort.SkuProductSnapshot(missingSnapshot.getProductId(), sku2, "Catalog Fallback Title", "https://cdn.nexus.com/fallback.jpg", true, "PLANAR-STD-01")
        ));
        when(sellerProfilePort.getSellerNamesByIds(any())).thenReturn(Map.of(
                sellerId, "Luxury Watch Store",
                seller2, "Audio Boutique"
        ));
        when(auctionRepository.getAdminStatsGroupedByStatus(isNull(), isNull(), isNull())).thenReturn(List.of(
                new Object[]{AuctionStatus.ACTIVE, 3L, 10L, new BigDecimal("35000000")},
                new Object[]{AuctionStatus.SCHEDULED, 2L, 0L, new BigDecimal("10000000")},
                new Object[]{AuctionStatus.ENDED, 1L, 4L, new BigDecimal("8000000")},
                new Object[]{AuctionStatus.SETTLED, 1L, 5L, new BigDecimal("9000000")},
                new Object[]{AuctionStatus.COMPLETED, 2L, 8L, new BigDecimal("20000000")},
                new Object[]{AuctionStatus.UNPAID, 1L, 3L, new BigDecimal("6000000")},
                new Object[]{AuctionStatus.CANCELLED, 1L, 0L, new BigDecimal("1000000")},
                new Object[]{AuctionStatus.FAILED, 1L, 0L, new BigDecimal("2000000")}
        ));

        PageResponse<AuctionResponse> res = service.listAdminAuctions(null, null, null, null, PageRequest.of(0, 10));

        assertEquals(2, res.items().size());

        AuctionResponse item1 = res.items().get(0);
        // Preserves persisted snapshot even though Catalog renamed it
        assertEquals("Original Rolex Snapshot", item1.productName());
        assertEquals("https://cdn.nexus.com/orig.jpg", item1.imageUrl());
        assertEquals("ROLEX-SUB-01", item1.skuCode());
        assertEquals("Luxury Watch Store", item1.sellerName());

        AuctionResponse item2 = res.items().get(1);
        // Falls back to Catalog when persisted snapshot is null
        assertEquals("Catalog Fallback Title", item2.productName());
        assertEquals("https://cdn.nexus.com/fallback.jpg", item2.imageUrl());
        assertEquals("PLANAR-STD-01", item2.skuCode());
        assertEquals("Audio Boutique", item2.sellerName());

        AdminAuctionSummaryDto summary = res.summary();
        assertNotNull(summary);
        assertEquals(12L, summary.totalAuctions());
        assertEquals(3L, summary.activeCount());
        assertEquals(2L, summary.scheduledCount());
        assertEquals(5L, summary.endedCount()); // ENDED(1) + SETTLED(1) + COMPLETED(2) + UNPAID(1)
        assertEquals(2L, summary.cancelledCount()); // CANCELLED(1) + FAILED(1)
        assertEquals(30L, summary.totalBids());
        assertEquals(new BigDecimal("35000000"), summary.activeVolume());

        // Single batch call each (zero N+1)
        verify(catalogPort, times(1)).getSnapshotsBySkuIds(any());
        verify(sellerProfilePort, times(1)).getSellerNamesByIds(any());
    }

    @Test
    @DisplayName("listAdminAuctions: degrades gracefully when catalog/user batch ports throw exceptions")
    void listAdminAuctions_degradesGracefullyOnPortErrors() {
        service.setCatalogPort(catalogPort);
        service.setSellerProfilePort(sellerProfilePort);

        Auction auction = Auction.create(
                UUID.randomUUID(), productId, skuId, sellerId,
                "Persisted Name", "https://cdn.nexus.com/persisted.jpg",
                new BigDecimal("10000000"), new BigDecimal("500000"),
                VisibilityType.PUBLIC, now.minus(Duration.ofHours(1)), now.plus(Duration.ofHours(5)),
                2, "RES-ERR", null, false, 0, 60L, 168L, 5, now
        );

        when(auctionRepository.findByAdminWithFilters(any(), any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(auction), PageRequest.of(0, 10), 1));
        when(catalogPort.getSnapshotsBySkuIds(any())).thenThrow(new RuntimeException("Catalog down"));
        when(sellerProfilePort.getSellerNamesByIds(any())).thenThrow(new RuntimeException("User service down"));

        PageResponse<AuctionResponse> res = service.listAdminAuctions(null, null, null, null, PageRequest.of(0, 10));
        assertEquals(1, res.items().size());
        assertEquals("Persisted Name", res.items().get(0).productName());
        assertNull(res.items().get(0).sellerName());
        assertNull(res.items().get(0).skuCode());
    }
}
