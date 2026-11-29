package com.nexus.auction.infrastructure.persistence;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.adapter.AuctionRepositoryAdapter;
import com.nexus.auction.infrastructure.persistence.adapter.BidRepositoryAdapter;
import com.nexus.auction.infrastructure.persistence.entity.AuctionAllowedBidderEntity;
import com.nexus.auction.infrastructure.persistence.entity.AuctionAllowedBidderId;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.entity.BidEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionAllowedBidderJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.BidJpaRepository;
import jakarta.persistence.Version;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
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
import org.springframework.data.domain.Pageable;

@ExtendWith(MockitoExtension.class)
class AuctionPersistenceTest {

    private final Instant now = Instant.parse("2026-11-08T12:00:00Z");

    @Mock
    private AuctionJpaRepository auctionJpaRepository;

    @Mock
    private AuctionAllowedBidderJpaRepository allowedBidderJpaRepository;

    @Mock
    private BidJpaRepository bidJpaRepository;

    private AuctionRepositoryAdapter auctionRepositoryAdapter;
    private BidRepositoryAdapter bidRepositoryAdapter;

    @BeforeEach
    void setUp() {
        auctionRepositoryAdapter = new AuctionRepositoryAdapter(auctionJpaRepository, allowedBidderJpaRepository);
        bidRepositoryAdapter = new BidRepositoryAdapter(bidJpaRepository);
    }

    @Test
    void auctionEntity_mapsAll30ColumnsAndHasOptimisticLockVersionAnnotation() throws Exception {
        Field versionField = AuctionEntity.class.getDeclaredField("version");
        assertTrue(versionField.isAnnotationPresent(Version.class), "AuctionEntity.version must have @Version");

        UUID id = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        UUID cancelledBy = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();

        AuctionEntity entity = new AuctionEntity(
                id,
                productId,
                skuId,
                sellerId,
                "Rolex Submariner Date",
                "https://cdn.nexus.test/rolex.jpg",
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.RESTRICTED,
                new BigDecimal("11500000"),
                bidderId,
                3,
                now.minus(Duration.ofHours(2)),
                now.plus(Duration.ofHours(2)),
                now.plus(Duration.ofHours(1)),
                2,
                2,
                AuctionStatus.SETTLED,
                now.minusSeconds(10),
                cancelledBy,
                "Audit test reason",
                Boolean.TRUE,
                winnerId,
                new BigDecimal("11500000"),
                now,
                now.plus(Duration.ofHours(24)),
                PaymentStatus.PENDING,
                "RES-999",
                5,
                now.minus(Duration.ofHours(3)),
                now
        );

        assertEquals(id, entity.getId());
        assertEquals(productId, entity.getProductId());
        assertEquals(skuId, entity.getSkuId());
        assertEquals(sellerId, entity.getSellerId());
        assertEquals("Rolex Submariner Date", entity.getProductNameSnapshot());
        assertEquals("https://cdn.nexus.test/rolex.jpg", entity.getImageUrlSnapshot());
        assertEquals(VisibilityType.RESTRICTED, entity.getVisibility());
        assertEquals(3, entity.getBidCount());
        assertEquals(2, entity.getExtensionCount());
        assertEquals(2, entity.getMaxExtensions());
        assertEquals(AuctionStatus.SETTLED, entity.getStatus());
        assertEquals(cancelledBy, entity.getCancelledBy());
        assertEquals("Audit test reason", entity.getCancelReason());
        assertEquals(Boolean.TRUE, entity.getCancelledByAdmin());
        assertEquals(winnerId, entity.getWinnerId());
        assertEquals(new BigDecimal("11500000"), entity.getFinalPrice());
        assertEquals(PaymentStatus.PENDING, entity.getPaymentStatus());
        assertEquals("RES-999", entity.getReservationId());
        assertEquals(5, entity.getVersion());
    }

    @Test
    void auctionRepositoryAdapter_roundTripDomainMappingAndRestrictedAllowedBidders() {
        UUID auctionId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID allowedBidder1 = UUID.randomUUID();
        UUID allowedBidder2 = UUID.randomUUID();

        Auction domainAuction = Auction.create(
                auctionId,
                productId,
                skuId,
                sellerId,
                "Patek Philippe",
                "https://cdn.nexus.test/patek.jpg",
                new BigDecimal("50000000"),
                new BigDecimal("1000000"),
                VisibilityType.RESTRICTED,
                now.plus(Duration.ofHours(1)),
                now.plus(Duration.ofHours(25)),
                2,
                "RES-PATEK-01",
                List.of(allowedBidder1, allowedBidder2),
                false,
                1L,
                60L,
                168L,
                5,
                now
        );

        when(auctionJpaRepository.saveAndFlush(any(AuctionEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        Auction saved = auctionRepositoryAdapter.save(domainAuction);

        assertEquals(auctionId, saved.getId());
        assertEquals(productId, saved.getProductId());
        assertEquals(skuId, saved.getSkuId());
        assertEquals("RES-PATEK-01", saved.getReservationId());
        assertEquals(VisibilityType.RESTRICTED, saved.getVisibility());
        assertEquals(Set.of(allowedBidder1, allowedBidder2), saved.getAllowedBidderIds());

        verify(allowedBidderJpaRepository).deleteByAuctionId(auctionId);
        verify(allowedBidderJpaRepository).saveAll(any());
    }

    @Test
    void auctionRepositoryAdapter_br01AndBr02Queries_delegateToJpaRepository() {
        UUID skuId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        when(auctionJpaRepository.existsBySkuIdAndStatusIn(
                eq(skuId),
                eq(List.of(AuctionStatus.SCHEDULED, AuctionStatus.ACTIVE))
        )).thenReturn(true);

        when(auctionJpaRepository.existsByProductIdAndStatusIn(
                eq(productId),
                eq(List.of(AuctionStatus.SCHEDULED, AuctionStatus.ACTIVE))
        )).thenReturn(true);

        when(auctionJpaRepository.countBySellerIdAndStatusIn(
                eq(sellerId),
                eq(List.of(AuctionStatus.SCHEDULED, AuctionStatus.ACTIVE))
        )).thenReturn(4L);

        assertTrue(auctionRepositoryAdapter.existsOpenAuctionBySkuId(skuId));
        assertTrue(auctionRepositoryAdapter.existsOpenAuctionByProductId(productId));
        assertEquals(4L, auctionRepositoryAdapter.countOpenAuctionsBySellerId(sellerId));
    }

    @Test
    void bidRepositoryAdapter_persistsStatusMaskedNameAndSupportsIdempotencyAndOutbidTransitions() {
        UUID bidId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        UUID bidderId = UUID.fromString("e1000000-0000-0000-0000-000000009a8b");

        Bid domainBid = new Bid(
                bidId,
                auctionId,
                bidderId,
                new BigDecimal("2500000"),
                BidStatus.WINNING,
                "idem-key-001",
                "N***A #9a8b",
                now
        );

        when(bidJpaRepository.save(any(BidEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        Bid saved = bidRepositoryAdapter.save(domainBid);
        assertEquals(BidStatus.WINNING, saved.status());
        assertEquals("N***A #9a8b", saved.maskedBidderName());

        BidEntity storedEntity = bidRepositoryAdapter.toEntity(domainBid);
        when(bidJpaRepository.findByAuctionIdAndBidderIdAndIdempotencyKey(auctionId, bidderId, "idem-key-001"))
                .thenReturn(Optional.of(storedEntity));

        Optional<Bid> found = bidRepositoryAdapter.findByAuctionIdAndBidderIdAndIdempotencyKey(
                auctionId, bidderId, "idem-key-001"
        );
        assertTrue(found.isPresent());
        assertEquals(bidId, found.get().id());
        assertEquals("N***A #9a8b", found.get().maskedBidderName());

        when(bidJpaRepository.updateStatusByAuctionId(auctionId, BidStatus.WINNING, BidStatus.OUTBID)).thenReturn(1);
        when(bidJpaRepository.updateStatusByAuctionId(auctionId, BidStatus.ACCEPTED, BidStatus.OUTBID)).thenReturn(0);

        int outbidCount = bidRepositoryAdapter.markPreviousWinningBidsAsOutbid(auctionId);
        assertEquals(1, outbidCount);
    }

    @Test
    void allowedBidderEntityAndCompositeId_implementEqualsAndHashCodeCorrectly() {
        UUID auctionId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        AuctionAllowedBidderId id1 = new AuctionAllowedBidderId(auctionId, userId);
        AuctionAllowedBidderId id2 = new AuctionAllowedBidderId(auctionId, userId);
        assertEquals(id1, id2);
        assertEquals(id1.hashCode(), id2.hashCode());

        AuctionAllowedBidderEntity entity = new AuctionAllowedBidderEntity(auctionId, userId, now);
        assertEquals(auctionId, entity.getAuctionId());
        assertEquals(userId, entity.getUserId());
        assertEquals(now, entity.getCreatedAt());
    }

    @Test
    void flywayMigrationsV2AndV3_existAndContainRequiredSchemaAndSeedDefinitions() throws IOException {
        String v2Sql = readResource("/db/migration/V2__align_use_case_schema.sql");
        assertTrue(v2Sql.contains("ADD VALUE IF NOT EXISTS 'COMPLETED'"));
        assertTrue(v2Sql.contains("ADD VALUE IF NOT EXISTS 'UNPAID'"));
        assertTrue(v2Sql.contains("ADD VALUE IF NOT EXISTS 'WINNING'"));
        assertTrue(v2Sql.contains("reservation_id"));
        assertTrue(v2Sql.contains("masked_bidder_name"));
        assertTrue(v2Sql.contains("ux_auctions_one_open_per_sku"));

        String v3Sql = readResource("/db/migration/V3__seed_auction_demo_data.sql");
        assertTrue(v3Sql.contains("INSERT INTO auctions"));
        assertTrue(v3Sql.contains("INSERT INTO auction_allowed_bidders"));
        assertTrue(v3Sql.contains("INSERT INTO bids"));
        assertTrue(v3Sql.contains("'COMPLETED'"));
        assertTrue(v3Sql.contains("'UNPAID'"));
        assertTrue(v3Sql.contains("'WINNING'"));
    }

    @Test
    void flywayMigrations_defineRequiredPerformanceIndexesForAuctionsBidsAndDeposits() throws IOException {
        String v1Sql = readResource("/db/migration/V1__init.sql");
        String v4Sql = readResource("/db/migration/V4__convert_enums_to_varchar.sql");
        String v5Sql = readResource("/db/migration/V5__auction_optional_settings.sql");

        // 1. auctions(status, end_time)
        assertTrue(v1Sql.contains("ix_auctions_status_end") && v1Sql.contains("on auctions (status, end_time)"));
        assertTrue(v4Sql.contains("ix_auctions_status_end") && v4Sql.contains("ON auctions (status, end_time)"));

        // 2. bids(auction_id, bid_time) — BidEntity.placedAt maps to bid_time
        assertTrue(v1Sql.contains("ix_bids_auction_time") && v1Sql.contains("on bids (auction_id, bid_time desc)"));
        assertTrue(v1Sql.contains("ix_bids_history") && v1Sql.contains("on bids (auction_id, bid_amount desc, bid_time)"));

        // 3. auction_deposits(auction_id, bidder_id) — backed by unique B-tree index uq_auction_deposits_bidder
        assertTrue(v5Sql.contains("uq_auction_deposits_bidder") && v5Sql.contains("UNIQUE (auction_id, bidder_id)"));
    }

    @Test
    void auctionRepositoryAdapter_findDiscoveryAuctions_delegatesToJpaRepository() {
        Pageable pageable = PageRequest.of(0, 10);
        AuctionEntity entity = new AuctionEntity(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Rolex Submariner", "http://image.png", new BigDecimal("10000000"), new BigDecimal("500000"),
                VisibilityType.PUBLIC, new BigDecimal("10000000"), null, 0,
                now, now.plusSeconds(3600), now.plusSeconds(3600), 0, 2,
                AuctionStatus.ACTIVE, null, null, null, null,
                null, null, null, null, null,
                null, 0, now, now
        );
        when(auctionJpaRepository.findPublicDiscoveryAuctions(any(), eq(true), eq("Rolex"), eq(VisibilityType.PUBLIC), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(entity), pageable, 1));

        Page<Auction> result = auctionRepositoryAdapter.findDiscoveryAuctions(
                List.of(AuctionStatus.ACTIVE), true, "Rolex", null, false, pageable
        );

        assertEquals(1, result.getTotalElements());
        assertEquals("Rolex Submariner", result.getContent().get(0).getProductNameSnapshot());
    }

    @Test
    void auctionRepositoryAdapter_findDiscoveryAuctions_withViewer_delegatesToDiscoveryQuery() {
        Pageable pageable = PageRequest.of(0, 10);
        UUID viewerId = UUID.randomUUID();
        AuctionEntity entity = new AuctionEntity(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Rolex Submariner", "http://image.png", new BigDecimal("10000000"), new BigDecimal("500000"),
                VisibilityType.PUBLIC, new BigDecimal("10000000"), null, 0,
                now, now.plusSeconds(3600), now.plusSeconds(3600), 0, 2,
                AuctionStatus.ACTIVE, null, null, null, null,
                null, null, null, null, null,
                null, 0, now, now
        );
        when(auctionJpaRepository.findDiscoveryAuctions(
                any(), eq(true), eq("Rolex"), eq(viewerId), eq(false),
                eq(VisibilityType.PUBLIC), eq(VisibilityType.RESTRICTED), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(entity), pageable, 1));

        Page<Auction> result = auctionRepositoryAdapter.findDiscoveryAuctions(
                List.of(AuctionStatus.ACTIVE), true, "Rolex", viewerId, false, pageable
        );

        assertEquals(1, result.getTotalElements());
        assertEquals("Rolex Submariner", result.getContent().get(0).getProductNameSnapshot());
    }

    @Test
    void auctionRepositoryAdapter_findAllByIds_delegatesToJpaRepository() {
        UUID id = UUID.randomUUID();
        AuctionEntity entity = new AuctionEntity(
                id, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Rolex Submariner", "http://image.png", new BigDecimal("10000000"), new BigDecimal("500000"),
                VisibilityType.PUBLIC, new BigDecimal("10000000"), null, 0,
                now, now.plusSeconds(3600), now.plusSeconds(3600), 0, 2,
                AuctionStatus.ACTIVE, null, null, null, null,
                null, null, null, null, null,
                null, 0, now, now
        );
        when(auctionJpaRepository.findAllById(List.of(id))).thenReturn(List.of(entity));

        List<Auction> result = auctionRepositoryAdapter.findAllByIds(List.of(id));
        assertEquals(1, result.size());
        assertEquals(id, result.get(0).getId());
    }

    @Test
    void bidRepositoryAdapter_newBuyerMethods_delegateCorrectly() {
        UUID auctionId = UUID.randomUUID();
        UUID bidderId = UUID.randomUUID();
        Pageable pageable = PageRequest.of(0, 20);

        BidEntity bidEntity = new BidEntity(
                UUID.randomUUID(), auctionId, bidderId, new BigDecimal("11000000"),
                now, BidStatus.WINNING, "idemp-1", "T***B #0002"
        );
        when(bidJpaRepository.findByAuctionId(auctionId, pageable))
                .thenReturn(new PageImpl<>(List.of(bidEntity), pageable, 1));
        when(bidJpaRepository.findByBidderWithFilters(bidderId, BidStatus.WINNING, pageable))
                .thenReturn(new PageImpl<>(List.of(bidEntity), pageable, 1));
        when(bidJpaRepository.existsByAuctionIdAndBidderId(auctionId, bidderId)).thenReturn(true);

        Page<Bid> pagedBids = bidRepositoryAdapter.findByAuctionIdPaged(auctionId, pageable);
        assertEquals(1, pagedBids.getTotalElements());

        Page<Bid> myBids = bidRepositoryAdapter.findByBidderIdPaged(bidderId, BidStatus.WINNING, pageable);
        assertEquals(1, myBids.getTotalElements());

        boolean exists = bidRepositoryAdapter.existsByAuctionIdAndBidderId(auctionId, bidderId);
        assertTrue(exists);
    }

    @Test
    void auctionRepositoryAdapter_getAdminStatsGroupedByStatus_delegatesToJpaRepository() {
        UUID sellerId = UUID.randomUUID();
        List<Object[]> expected = List.of(
                new Object[]{AuctionStatus.ACTIVE, 3L, 12L, new BigDecimal("45000000")},
                new Object[]{AuctionStatus.SCHEDULED, 2L, 0L, new BigDecimal("20000000")}
        );
        when(auctionJpaRepository.getAdminStatsGroupedByStatus(sellerId, VisibilityType.PUBLIC, "Rolex"))
                .thenReturn(expected);

        List<Object[]> actual = auctionRepositoryAdapter.getAdminStatsGroupedByStatus(sellerId, VisibilityType.PUBLIC, "  Rolex  ");
        assertEquals(2, actual.size());
        verify(auctionJpaRepository).getAdminStatsGroupedByStatus(sellerId, VisibilityType.PUBLIC, "Rolex");
    }

    @Test
    void auctionRepositoryAdapter_slugMethods_mapAndDelegate() {
        UUID id = UUID.randomUUID();
        AuctionEntity entity = new AuctionEntity(
                id, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "Đồng hồ Christopher Ward C60", "http://image.png", new BigDecimal("18000000"), new BigDecimal("500000"),
                VisibilityType.PUBLIC, new BigDecimal("18000000"), null, 0,
                now, now.plusSeconds(3600), now.plusSeconds(3600), 0, 2,
                AuctionStatus.ACTIVE, null, null, null, null,
                null, null, null, null, null,
                null, 0, now, now
        );
        entity.setSlug("dong-ho-christopher-ward-c60");

        when(auctionJpaRepository.existsBySlug("dong-ho-christopher-ward-c60")).thenReturn(true);
        when(auctionJpaRepository.findIdBySlug("dong-ho-christopher-ward-c60")).thenReturn(Optional.of(id));
        when(auctionJpaRepository.findBySlug("dong-ho-christopher-ward-c60")).thenReturn(Optional.of(entity));

        assertTrue(auctionRepositoryAdapter.existsBySlug("dong-ho-christopher-ward-c60"));
        assertEquals(Optional.of(id), auctionRepositoryAdapter.findIdBySlug("dong-ho-christopher-ward-c60"));
        Optional<Auction> found = auctionRepositoryAdapter.findBySlug("dong-ho-christopher-ward-c60");
        assertTrue(found.isPresent());
        assertEquals("dong-ho-christopher-ward-c60", found.get().getSlug());

        AuctionEntity mappedEntity = auctionRepositoryAdapter.toEntity(found.get());
        assertEquals("dong-ho-christopher-ward-c60", mappedEntity.getSlug());
    }

    private String readResource(String path) throws IOException {
        try (InputStream is = getClass().getResourceAsStream(path)) {
            assertNotNull(is, "Missing classpath resource: " + path);
            return new String(is.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
