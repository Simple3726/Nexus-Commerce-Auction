package com.nexus.auction.application.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.CreateSellerAuctionCommand;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.SellerDashboardDto;
import com.nexus.auction.application.dto.UpdateSellerAuctionCommand;
import com.nexus.auction.application.port.out.AuctionRealtimePublisher;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.CatalogOwnershipPort;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.application.port.out.InventoryReservationPort;
import com.nexus.auction.application.port.out.SellerProfilePort;
import com.nexus.auction.domain.event.AuctionCancelled;
import com.nexus.auction.domain.event.AuctionCreated;
import com.nexus.auction.domain.event.AuctionUpdated;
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
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

@ExtendWith(MockitoExtension.class)
class SellerAuctionServiceTest {

    private final Instant now = Instant.parse("2026-11-09T10:00:00Z");
    private final Clock clock = Clock.fixed(now, ZoneOffset.UTC);

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private CatalogOwnershipPort catalogPort;

    @Mock
    private InventoryReservationPort inventoryPort;

    @Mock
    private DomainEventPublisher eventPublisher;

    @Mock
    private AuctionRealtimePublisher realtimePublisher;

    @Mock
    private AuctionRoomCache roomCache;

    private SellerAuctionService service;

    private final UUID sellerId = UUID.randomUUID();
    private final UUID productId = UUID.randomUUID();
    private final UUID skuId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new SellerAuctionService(
                auctionRepository,
                catalogPort,
                inventoryPort,
                eventPublisher,
                clock,
                60L,   // minDurationMinutes
                168L,  // maxDurationHours
                5      // maxActiveAuctions
        );
        service.setRealtimePublisher(realtimePublisher);
        service.setRoomCache(roomCache);
    }

    @Test
    @DisplayName("Tạo phiên đấu giá thành công: Kiểm tra giữ kho và phát event auction.created.v1")
    void createAuction_success_publicAuction() {
        CreateSellerAuctionCommand cmd = new CreateSellerAuctionCommand(
                productId,
                skuId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(25)),
                "Rolex Submariner",
                "https://image.url",
                null
        );

        when(auctionRepository.existsOpenAuctionBySkuId(skuId)).thenReturn(false);
        when(auctionRepository.countOpenAuctionsBySellerId(sellerId)).thenReturn(1L);
        when(catalogPort.verifyOwnershipAndGetSnapshot(eq(sellerId), eq(productId), eq(skuId), any(), any()))
                .thenReturn(new CatalogOwnershipPort.SkuProductSnapshot(productId, skuId, "Rolex Submariner", "https://image.url", true, "ROLEX-SUB-01"));
        when(inventoryPort.reserveInventory(eq(skuId), any(), eq(1), anyLong()))
                .thenReturn(new InventoryReservationPort.ReservationResult("RES-001", true, "OK"));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionResponse response = service.createAuction(sellerId, cmd);

        assertNotNull(response);
        assertEquals(sellerId, response.sellerId());
        assertEquals("Rolex Submariner", response.productName());
        assertEquals("ROLEX-SUB-01", response.skuCode());
        assertEquals("rolex-submariner", response.slug());
        assertEquals(AuctionStatus.SCHEDULED, response.status());
        assertEquals("RES-001", response.reservationId());
        assertTrue(response.depositRequired());
        assertEquals(new BigDecimal("1000000"), response.depositAmount());

        verify(eventPublisher).publish(eq("Auction"), any(), eq(AuctionCreated.TYPE), any(AuctionCreated.class));
    }

    @Test
    @DisplayName("Tạo phiên đấu giá: tự động thêm hậu tố -2 khi slug bị trùng")
    void createAuction_appendsSuffixWhenSlugExists() {
        CreateSellerAuctionCommand cmd = new CreateSellerAuctionCommand(
                productId,
                skuId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(25)),
                "Rolex Submariner",
                "https://image.url",
                null
        );

        when(auctionRepository.existsOpenAuctionBySkuId(skuId)).thenReturn(false);
        when(auctionRepository.countOpenAuctionsBySellerId(sellerId)).thenReturn(0L);
        when(catalogPort.verifyOwnershipAndGetSnapshot(eq(sellerId), eq(productId), eq(skuId), any(), any()))
                .thenReturn(new CatalogOwnershipPort.SkuProductSnapshot(productId, skuId, "Rolex Submariner", "https://image.url", true));
        when(inventoryPort.reserveInventory(eq(skuId), any(), eq(1), anyLong()))
                .thenReturn(new InventoryReservationPort.ReservationResult("RES-002", true, "OK"));
        when(auctionRepository.existsBySlug("rolex-submariner")).thenReturn(true);
        when(auctionRepository.existsBySlug("rolex-submariner-2")).thenReturn(false);
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionResponse response = service.createAuction(sellerId, cmd);
        assertEquals("rolex-submariner-2", response.slug());
    }

    @Test
    @DisplayName("Tạo phiên thất bại khi SKU đã có phiên đang mở (BR-01)")
    void createAuction_fails_whenSkuAlreadyHasOpenAuction() {
        CreateSellerAuctionCommand cmd = new CreateSellerAuctionCommand(
                productId,
                skuId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(5)),
                "Product A",
                "https://image.url",
                null
        );

        when(auctionRepository.existsOpenAuctionBySkuId(skuId)).thenReturn(true);

        BusinessException ex = assertThrows(BusinessException.class, () -> service.createAuction(sellerId, cmd));
        assertEquals(AuctionErrorCode.SKU_ALREADY_IN_OPEN_AUCTION, ex.getErrorCode());
        verifyNoInteractions(inventoryPort);
    }

    @Test
    @DisplayName("Tạo phiên thất bại khi Seller vượt quá giới hạn phiên đang mở (BR-02 / BR-14)")
    void createAuction_fails_whenSellerActiveLimitExceeded() {
        CreateSellerAuctionCommand cmd = new CreateSellerAuctionCommand(
                productId,
                skuId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(5)),
                "Product B",
                "https://image.url",
                null
        );

        when(auctionRepository.existsOpenAuctionBySkuId(skuId)).thenReturn(false);
        when(auctionRepository.countOpenAuctionsBySellerId(sellerId)).thenReturn(5L);

        BusinessException ex = assertThrows(BusinessException.class, () -> service.createAuction(sellerId, cmd));
        assertEquals(AuctionErrorCode.SELLER_MAX_ACTIVE_AUCTIONS_EXCEEDED, ex.getErrorCode());
        verifyNoInteractions(inventoryPort);
    }

    @Test
    @DisplayName("Cơ chế bù trừ E4: Khi lưu DB thất bại, phải gọi releaseReservation để nhả tồn kho")
    void createAuction_compensatesInventoryRelease_whenDatabaseSaveThrows() {
        CreateSellerAuctionCommand cmd = new CreateSellerAuctionCommand(
                productId,
                skuId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(5)),
                "Product C",
                "https://image.url",
                null
        );

        when(auctionRepository.existsOpenAuctionBySkuId(skuId)).thenReturn(false);
        when(auctionRepository.countOpenAuctionsBySellerId(sellerId)).thenReturn(0L);
        when(catalogPort.verifyOwnershipAndGetSnapshot(any(), any(), any(), any(), any()))
                .thenReturn(new CatalogOwnershipPort.SkuProductSnapshot(productId, skuId, "Product C", "https://image.url", true));
        when(inventoryPort.reserveInventory(eq(skuId), any(), eq(1), anyLong()))
                .thenReturn(new InventoryReservationPort.ReservationResult("RES-FAIL-COMP", true, "OK"));
        when(auctionRepository.save(any(Auction.class))).thenThrow(new DataIntegrityViolationException("Unique constraint failed"));

        assertThrows(DataIntegrityViolationException.class, () -> service.createAuction(sellerId, cmd));

        // Xác thực compensation đã được kích hoạt
        verify(inventoryPort).releaseReservation(eq("RES-FAIL-COMP"), eq(skuId), any(), contains("COMPENSATION"));
    }

    @Test
    @DisplayName("UC-AUC-05: Cập nhật cấu hình phiên đấu giá trước giờ mở thành công")
    void updateAuction_success_whenScheduled() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(2)),
                now.plus(Duration.ofHours(10)),
                null,
                false,
                0,
                now
        );

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateSellerAuctionCommand cmd = new UpdateSellerAuctionCommand(
                new BigDecimal("12000000"),
                new BigDecimal("1000000"),
                now.plus(Duration.ofHours(3)),
                now.plus(Duration.ofHours(12)),
                VisibilityType.PUBLIC,
                null
        );

        AuctionResponse response = service.updateAuction(sellerId, auctionId, cmd);

        assertNotNull(response);
        assertEquals(new BigDecimal("12000000"), response.startingPrice());
        assertEquals(new BigDecimal("1000000"), response.bidIncrement());
        verify(eventPublisher).publish(eq("Auction"), eq(auctionId.toString()), eq(AuctionUpdated.TYPE), any());
        verify(roomCache).evict(auctionId);
    }

    @Test
    @DisplayName("Cập nhật cấu hình thất bại khi Seller không phải chủ sở hữu")
    void updateAuction_fails_whenNotOwner() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(2)),
                now.plus(Duration.ofHours(10)),
                null,
                false,
                0,
                now
        );

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        UUID anotherSeller = UUID.randomUUID();
        UpdateSellerAuctionCommand cmd = new UpdateSellerAuctionCommand(
                new BigDecimal("12000000"),
                null, null, null, null, null
        );

        BusinessException ex = assertThrows(BusinessException.class, () -> service.updateAuction(anotherSeller, auctionId, cmd));
        assertEquals(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP, ex.getErrorCode());
    }

    @Test
    @DisplayName("UC-AUC-06: Seller hủy phiên đấu giá thành công khi chưa có ai đặt giá")
    void cancelAuction_success_whenZeroBids() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                productId.toString(),
                "https://image.url",
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(2)),
                now.plus(Duration.ofHours(10)),
                2,
                "RES-CANCEL-01",
                null,
                false,
                0,
                60L,
                168L,
                5,
                now
        );

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionResponse response = service.cancelAuction(sellerId, auctionId, "Không có nhu cầu bán nữa");

        assertNotNull(response);
        assertEquals(AuctionStatus.CANCELLED, response.status());
        assertEquals("Không có nhu cầu bán nữa", response.cancelReason());
        assertEquals(sellerId, response.cancelledBy());
        assertFalse(response.cancelledByAdmin());

        // Kiểm tra nhả kho và phát sự kiện hủy
        verify(inventoryPort).releaseReservation(eq("RES-CANCEL-01"), eq(skuId), eq(auctionId), any());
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
    @DisplayName("Seller hủy phiên thất bại khi đã có người đặt giá (Rule E6)")
    void cancelAuction_fails_whenHasBids() {
        UUID auctionId = UUID.randomUUID();
        Auction auction = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.minus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(5)),
                null,
                false,
                0,
                now
        );
        auction.activate(now);
        auction.placeBid(UUID.randomUUID(), new BigDecimal("10000000"), now);

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(auction));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.cancelAuction(sellerId, auctionId, "Muốn hủy"));
        assertEquals(AuctionErrorCode.CANNOT_CANCEL_AUCTION_WITH_BIDS, ex.getErrorCode());
        verifyNoInteractions(inventoryPort);
    }

    @Test
    @DisplayName("Lấy danh sách phiên của Seller phân trang")
    void listSellerAuctions_returnsPagedResult() {
        Auction auction = Auction.create(
                UUID.randomUUID(),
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

        when(auctionRepository.findBySellerWithFilters(eq(sellerId), eq(AuctionStatus.SCHEDULED), eq(null), any()))
                .thenReturn(new PageImpl<>(List.of(auction), PageRequest.of(0, 10), 1));

        PageResponse<AuctionResponse> res = service.listSellerAuctions(sellerId, AuctionStatus.SCHEDULED, null, PageRequest.of(0, 10));

        assertNotNull(res);
        assertEquals(1, res.totalElements());
        assertEquals(1, res.items().size());
    }

    @Test
    @DisplayName("Thống kê Seller Dashboard tổng hợp chính xác số lượng và doanh thu")
    void getSellerDashboard_aggregatesMetricsCorrectly() {
        List<Object[]> rows = List.of(
                new Object[]{AuctionStatus.SCHEDULED, 2L, 0L, BigDecimal.ZERO, BigDecimal.ZERO},
                new Object[]{AuctionStatus.ACTIVE, 3L, 12L, BigDecimal.ZERO, new BigDecimal("45000000")},
                new Object[]{AuctionStatus.COMPLETED, 5L, 25L, new BigDecimal("120000000"), new BigDecimal("120000000")},
                new Object[]{AuctionStatus.CANCELLED, 1L, 0L, BigDecimal.ZERO, BigDecimal.ZERO}
        );

        when(auctionRepository.getSellerStatsGroupedByStatus(sellerId)).thenReturn(rows);

        SellerDashboardDto dashboard = service.getSellerDashboard(sellerId);

        assertNotNull(dashboard);
        assertEquals(11L, dashboard.totalAuctions());
        assertEquals(2L, dashboard.scheduledCount());
        assertEquals(3L, dashboard.activeCount());
        assertEquals(5L, dashboard.completedCount());
        assertEquals(1L, dashboard.cancelledCount());
        assertEquals(37L, dashboard.totalBids());
        assertEquals(new BigDecimal("120000000"), dashboard.completedRevenue());
        assertEquals(new BigDecimal("45000000"), dashboard.activeProjectedValue());
    }

    @Test
    @DisplayName("Tạo phiên có certificate: ánh xạ sang Domain model và lưu thành công")
    void createAuction_withCertificate_setsCertificateOnSavedAuction() {
        var certDto = new com.nexus.auction.application.dto.InspectionCertificateDto(
                "NX-CERT-888",
                "Chuyên gia thẩm định",
                java.time.LocalDate.of(2026, 11, 10),
                "VERIFIED",
                "Tình trạng hoàn hảo",
                List.of(new com.nexus.auction.application.dto.InspectionCertificateDto.FindingItemDto("Mặt kính", "Sapphire"))
        );

        CreateSellerAuctionCommand cmd = new CreateSellerAuctionCommand(
                productId,
                skuId,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(25)),
                "Rolex Submariner",
                "https://image.url",
                null,
                certDto
        );

        when(auctionRepository.existsOpenAuctionBySkuId(skuId)).thenReturn(false);
        when(auctionRepository.countOpenAuctionsBySellerId(sellerId)).thenReturn(0L);
        when(catalogPort.verifyOwnershipAndGetSnapshot(eq(sellerId), eq(productId), eq(skuId), any(), any()))
                .thenReturn(new CatalogOwnershipPort.SkuProductSnapshot(productId, skuId, "Rolex Submariner", "https://image.url", true));
        when(inventoryPort.reserveInventory(eq(skuId), any(), eq(1), anyLong()))
                .thenReturn(new InventoryReservationPort.ReservationResult("RES-888", true, "OK"));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionResponse res = service.createAuction(sellerId, cmd);

        assertNotNull(res);
        assertNotNull(res.inspectionCertificate());
        assertEquals("NX-CERT-888", res.inspectionCertificate().certificateCode());
        assertEquals("Chuyên gia thẩm định", res.inspectionCertificate().inspector());
        assertEquals(1, res.inspectionCertificate().findings().size());

        org.mockito.ArgumentCaptor<Auction> captor = org.mockito.ArgumentCaptor.forClass(Auction.class);
        verify(auctionRepository).save(captor.capture());
        assertNotNull(captor.getValue().getCertificate());
        assertEquals("NX-CERT-888", captor.getValue().getCertificate().certificateCode());
    }

    @Test
    @DisplayName("Cập nhật phiên có partial certificate: merge chính xác và không làm mất inspectionDate/findings")
    void updateAuction_partialCertificateUpdate_mergesWithExisting() {
        UUID auctionId = UUID.randomUUID();
        Auction existing = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Rolex Submariner",
                "https://image.url",
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(2)),
                now.plus(Duration.ofHours(26)),
                2,
                "RES-111",
                List.of(),
                false,
                1,
                60L,
                168L,
                5,
                now
        );
        existing.setCertificate(new com.nexus.auction.domain.model.AuctionCertificate(
                "NX-CERT-ORIGINAL",
                "Giám định viên A",
                java.time.LocalDate.of(2026, 10, 1),
                "PASSED",
                "Ban đầu",
                List.of(new com.nexus.auction.domain.model.AuctionCertificate.FindingItem("Kim", "Vàng trắng"))
        ));

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(existing));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        var partialCertDto = new com.nexus.auction.application.dto.InspectionCertificateDto(
                "NX-CERT-UPDATED",
                null,
                null,
                "EXCELLENT",
                "Kết luận cập nhật",
                null
        );

        UpdateSellerAuctionCommand cmd = new UpdateSellerAuctionCommand(
                new BigDecimal("11000000"),
                new BigDecimal("500000"),
                now.plus(Duration.ofHours(2)),
                now.plus(Duration.ofHours(26)),
                VisibilityType.PUBLIC,
                List.of(),
                partialCertDto
        );

        AuctionResponse res = service.updateAuction(sellerId, auctionId, cmd);

        assertNotNull(res);
        assertNotNull(res.inspectionCertificate());
        assertEquals("NX-CERT-UPDATED", res.inspectionCertificate().certificateCode());
        assertEquals("Giám định viên A", res.inspectionCertificate().inspector()); // Giữ nguyên
        assertEquals(java.time.LocalDate.of(2026, 10, 1), res.inspectionCertificate().inspectionDate()); // Giữ nguyên
        assertEquals("EXCELLENT", res.inspectionCertificate().statusBadge()); // Cập nhật
        assertEquals("Kết luận cập nhật", res.inspectionCertificate().summary()); // Cập nhật
        assertEquals(1, res.inspectionCertificate().findings().size()); // Giữ nguyên findings
    }

    @Test
    @DisplayName("Cập nhật phiên omit certificate (null): giữ nguyên certificate hiện có")
    void updateAuction_omittedCertificate_keepsExistingCertificateUnchanged() {
        UUID auctionId = UUID.randomUUID();
        Auction existing = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Rolex Submariner",
                "https://image.url",
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(2)),
                now.plus(Duration.ofHours(26)),
                2,
                "RES-111",
                List.of(),
                false,
                1,
                60L,
                168L,
                5,
                now
        );
        var originalCert = new com.nexus.auction.domain.model.AuctionCertificate(
                "NX-CERT-PRESERVE",
                "Thẩm định viên B",
                java.time.LocalDate.of(2026, 9, 20),
                "MINT",
                "Tình trạng như mới",
                List.of()
        );
        existing.setCertificate(originalCert);

        when(auctionRepository.findById(auctionId)).thenReturn(Optional.of(existing));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateSellerAuctionCommand cmd = new UpdateSellerAuctionCommand(
                new BigDecimal("12000000"),
                new BigDecimal("500000"),
                now.plus(Duration.ofHours(2)),
                now.plus(Duration.ofHours(26)),
                VisibilityType.PUBLIC,
                List.of(),
                null // Omitted
        );

        AuctionResponse res = service.updateAuction(sellerId, auctionId, cmd);

        assertNotNull(res);
        assertNotNull(res.inspectionCertificate());
        assertEquals("NX-CERT-PRESERVE", res.inspectionCertificate().certificateCode());
        assertEquals("Thẩm định viên B", res.inspectionCertificate().inspector());
    }

    @Test
    @DisplayName("Tạo phiên lưu đầy đủ snapshot sản phẩm/seller, canonical SKU và fallback SellerProfilePort")
    void createAuction_persistsCanonicalIdsAndFullProductSellerSnapshots() {
        UUID canonicalSkuId = UUID.randomUUID();
        UUID storeId = UUID.randomUUID();
        SellerProfilePort sellerProfilePort = mock(SellerProfilePort.class);
        service.setSellerProfilePort(sellerProfilePort);

        CreateSellerAuctionCommand cmd = new CreateSellerAuctionCommand(
                null,
                productId, // caller passed productId instead of variantId
                new BigDecimal("15000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(25)),
                "Fallback Name",
                "https://fallback.url",
                null
        );

        when(auctionRepository.existsOpenAuctionBySkuId(productId)).thenReturn(false);
        when(auctionRepository.existsOpenAuctionBySkuId(canonicalSkuId)).thenReturn(false);
        when(auctionRepository.countOpenAuctionsBySellerId(sellerId)).thenReturn(0L);
        when(catalogPort.verifyOwnershipAndGetSnapshot(eq(sellerId), isNull(), eq(productId), any(), any()))
                .thenReturn(new CatalogOwnershipPort.SkuProductSnapshot(
                        productId,
                        canonicalSkuId,
                        "Omega Speedmaster Moonwatch",
                        "https://cdn.nexus.com/omega-1.jpg",
                        true,
                        "OMEGA-SPEED-01",
                        "Calibre 3861 Sapphire Sandwich",
                        "LIKE_NEW",
                        "Đồng hồ cao cấp",
                        "Sapphire 42mm",
                        List.of("https://cdn.nexus.com/omega-1.jpg", "https://cdn.nexus.com/omega-2.jpg"),
                        null, // missing in catalog snapshot -> triggers SellerProfilePort fallback
                        "https://cdn.nexus.com/seller-avatar.jpg",
                        storeId
                ));
        when(sellerProfilePort.getSellerNamesByIds(List.of(sellerId)))
                .thenReturn(java.util.Map.of(sellerId, "Hanoi Horology Boutique"));
        when(inventoryPort.reserveInventory(eq(canonicalSkuId), any(), eq(1), anyLong()))
                .thenReturn(new InventoryReservationPort.ReservationResult("RES-CANON-1", true, "OK"));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionResponse response = service.createAuction(sellerId, cmd);

        assertEquals(productId, response.productId());
        assertEquals(canonicalSkuId, response.skuId());
        assertEquals("OMEGA-SPEED-01", response.skuCode());
        assertEquals("Hanoi Horology Boutique", response.sellerName());

        org.mockito.ArgumentCaptor<Auction> captor = org.mockito.ArgumentCaptor.forClass(Auction.class);
        verify(auctionRepository).save(captor.capture());
        Auction saved = captor.getValue();
        assertEquals("Calibre 3861 Sapphire Sandwich", saved.getProductDescriptionSnapshot());
        assertEquals("LIKE_NEW", saved.getProductConditionSnapshot());
        assertEquals("Đồng hồ cao cấp", saved.getProductCategorySnapshot());
        assertEquals("OMEGA-SPEED-01", saved.getSkuCodeSnapshot());
        assertEquals("Sapphire 42mm", saved.getVariantNameSnapshot());
        assertEquals(List.of("https://cdn.nexus.com/omega-1.jpg", "https://cdn.nexus.com/omega-2.jpg"), saved.getImageUrlsSnapshot());
        assertEquals("Hanoi Horology Boutique", saved.getSellerNameSnapshot());
        assertEquals("https://cdn.nexus.com/seller-avatar.jpg", saved.getSellerAvatarUrlSnapshot());
        assertEquals(storeId, saved.getSellerStoreIdSnapshot());
    }
}
