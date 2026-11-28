package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AdminAuctionSummaryDto;
import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.AdminAuctionUseCase;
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
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminAuctionService implements AdminAuctionUseCase {

    private static final Logger log = LoggerFactory.getLogger(AdminAuctionService.class);

    private final AuctionRepository auctions;
    private final InventoryReservationPort inventoryPort;
    private final DomainEventPublisher events;
    private final Clock clock;
    private final AuctionDepositService depositService;
    private CatalogOwnershipPort catalogPort;
    private SellerProfilePort sellerProfilePort;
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

    @Autowired(required = false)
    public void setCatalogPort(CatalogOwnershipPort catalogPort) {
        this.catalogPort = catalogPort;
    }

    @Autowired(required = false)
    public void setSellerProfilePort(SellerProfilePort sellerProfilePort) {
        this.sellerProfilePort = sellerProfilePort;
    }

    @Autowired
    public AdminAuctionService(
            AuctionRepository auctions,
            InventoryReservationPort inventoryPort,
            DomainEventPublisher events,
            Clock clock,
            @Autowired(required = false) AuctionDepositService depositService,
            @Autowired(required = false) CatalogOwnershipPort catalogPort,
            @Autowired(required = false) SellerProfilePort sellerProfilePort
    ) {
        this.auctions = auctions;
        this.inventoryPort = inventoryPort;
        this.events = events;
        this.clock = clock;
        this.depositService = depositService;
        this.catalogPort = catalogPort;
        this.sellerProfilePort = sellerProfilePort;
    }

    public AdminAuctionService(
            AuctionRepository auctions,
            InventoryReservationPort inventoryPort,
            DomainEventPublisher events,
            Clock clock,
            AuctionDepositService depositService
    ) {
        this(auctions, inventoryPort, events, clock, depositService, null, null);
    }

    public AdminAuctionService(
            AuctionRepository auctions,
            InventoryReservationPort inventoryPort,
            DomainEventPublisher events,
            Clock clock
    ) {
        this(auctions, inventoryPort, events, clock, null, null, null);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AuctionResponse> listAdminAuctions(
            AuctionStatus status,
            UUID sellerId,
            VisibilityType visibility,
            String keyword,
            Pageable pageable
    ) {
        Page<Auction> page = auctions.findByAdminWithFilters(status, sellerId, visibility, keyword, pageable);
        List<Auction> content = page.getContent();

        Map<UUID, CatalogOwnershipPort.SkuProductSnapshot> skuSnapshots = Map.of();
        if (catalogPort != null && content != null && !content.isEmpty()) {
            List<UUID> skuIds = content.stream()
                    .map(Auction::getSkuId)
                    .filter(Objects::nonNull)
                    .distinct()
                    .toList();
            if (!skuIds.isEmpty()) {
                try {
                    Map<UUID, CatalogOwnershipPort.SkuProductSnapshot> fetched = catalogPort.getSnapshotsBySkuIds(skuIds);
                    if (fetched != null) {
                        skuSnapshots = fetched;
                    }
                } catch (Exception ex) {
                    log.warn("Catalog batch snapshot lookup failed (falling back to persisted snapshots): {}", ex.getMessage());
                }
            }
        }

        Map<UUID, String> sellerNames = Map.of();
        if (sellerProfilePort != null && content != null && !content.isEmpty()) {
            List<UUID> sellerIds = content.stream()
                    .map(Auction::getSellerId)
                    .filter(Objects::nonNull)
                    .distinct()
                    .toList();
            if (!sellerIds.isEmpty()) {
                try {
                    Map<UUID, String> fetched = sellerProfilePort.getSellerNamesByIds(sellerIds);
                    if (fetched != null) {
                        sellerNames = fetched;
                    }
                } catch (Exception ex) {
                    log.warn("Seller profile batch lookup failed (sellerName will remain null): {}", ex.getMessage());
                }
            }
        }

        final Map<UUID, CatalogOwnershipPort.SkuProductSnapshot> finalSkuSnapshots = skuSnapshots;
        final Map<UUID, String> finalSellerNames = sellerNames;

        Page<AuctionResponse> mapped = page.map(auction -> {
            CatalogOwnershipPort.SkuProductSnapshot snap = auction.getSkuId() != null
                    ? finalSkuSnapshots.get(auction.getSkuId())
                    : null;

            String productNameSnapshot = hasText(auction.getProductNameSnapshot())
                    ? auction.getProductNameSnapshot()
                    : (snap != null && hasText(snap.productName()) ? snap.productName() : null);

            String imageUrlSnapshot = hasText(auction.getImageUrlSnapshot())
                    ? auction.getImageUrlSnapshot()
                    : (snap != null && hasText(snap.imageUrl()) ? snap.imageUrl() : null);

            String skuCode = hasText(auction.getSkuCodeSnapshot())
                    ? auction.getSkuCodeSnapshot()
                    : ((snap != null && hasText(snap.skuCode())) ? snap.skuCode() : null);
            String liveSellerName = auction.getSellerId() != null ? finalSellerNames.get(auction.getSellerId()) : null;
            String sellerName = hasText(liveSellerName) ? liveSellerName : auction.getSellerNameSnapshot();

            return AuctionResponse.fromDomain(
                    auction,
                    productNameSnapshot,
                    imageUrlSnapshot,
                    sellerName,
                    skuCode
            );
        });

        AdminAuctionSummaryDto summary = getAdminAuctionStats(sellerId, visibility, keyword);
        return PageResponse.from(mapped, summary);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminAuctionSummaryDto getAdminAuctionStats(
            UUID sellerId,
            VisibilityType visibility,
            String keyword
    ) {
        List<Object[]> rows = auctions.getAdminStatsGroupedByStatus(sellerId, visibility, keyword);

        long totalAuctions = 0L;
        long activeCount = 0L;
        long scheduledCount = 0L;
        long rawEndedCount = 0L;
        long settledCount = 0L;
        long completedCount = 0L;
        long unpaidCount = 0L;
        long rawCancelledCount = 0L;
        long failedCount = 0L;
        long totalBids = 0L;
        BigDecimal activeVolume = BigDecimal.ZERO;

        if (rows != null) {
            for (Object[] row : rows) {
                if (row == null || row.length < 4 || row[0] == null) {
                    continue;
                }
                AuctionStatus status = row[0] instanceof AuctionStatus st
                        ? st
                        : AuctionStatus.valueOf(row[0].toString());
                long count = row[1] != null ? ((Number) row[1]).longValue() : 0L;
                long bids = row[2] != null ? ((Number) row[2]).longValue() : 0L;
                BigDecimal sumCurrentPrice = row[3] != null ? new BigDecimal(row[3].toString()) : BigDecimal.ZERO;

                totalAuctions += count;
                totalBids += bids;

                switch (status) {
                    case ACTIVE -> {
                        activeCount += count;
                        activeVolume = activeVolume.add(sumCurrentPrice);
                    }
                    case SCHEDULED -> scheduledCount += count;
                    case ENDED -> rawEndedCount += count;
                    case SETTLED -> settledCount += count;
                    case COMPLETED -> completedCount += count;
                    case UNPAID -> unpaidCount += count;
                    case CANCELLED -> rawCancelledCount += count;
                    case FAILED -> failedCount += count;
                    case DRAFT -> {
                        // Included in totalAuctions only
                    }
                }
            }
        }

        long endedCount = rawEndedCount + settledCount + completedCount + unpaidCount;
        long cancelledCount = rawCancelledCount + failedCount;

        return new AdminAuctionSummaryDto(
                totalAuctions,
                activeCount,
                scheduledCount,
                endedCount,
                settledCount,
                completedCount,
                unpaidCount,
                cancelledCount,
                failedCount,
                totalBids,
                activeVolume
        );
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    @Override
    @Transactional
    public AuctionResponse forceCancelAuction(UUID adminId, UUID auctionId, String reason) {
        Objects.requireNonNull(adminId, "adminId is required");
        Objects.requireNonNull(auctionId, "auctionId is required");

        Instant now = clock.instant();
        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        AuctionStatus prevStatus = auction.getStatus();

        // BR-12 & E7: Admin cưỡng chế hủy (chặn nếu đã COMPLETED)
        auction.forceCancelByAdmin(adminId, reason, now);

        Auction saved = auctions.save(auction);

        // Nhả kho bên Fulfillment
        inventoryPort.releaseReservation(
                saved.getReservationId(),
                saved.getSkuId(),
                saved.getId(),
                reason != null ? reason : "ADMIN_FORCE_CANCELLED"
        );

        // Ghi Outbox sự kiện hủy
        AuctionCancelled cancelledEvent = new AuctionCancelled(
                saved.getId(),
                saved.getProductId(),
                saved.getSkuId(),
                saved.getSellerId(),
                saved.getReservationId(),
                adminId,
                reason,
                true,
                prevStatus,
                saved.getWinnerId(),
                now
        );
        events.publish("Auction", saved.getId().toString(), AuctionCancelled.TYPE, cancelledEvent);

        if (depositService != null && saved.isDepositRequired()) {
            try {
                depositService.releaseAllDeposits(saved.getId());
            } catch (Exception ex) {
                log.error("Failed to release deposits on admin force cancel for auction {}: {}", saved.getId(), ex.getMessage());
            }
        }

        if (roomCache != null) {
            roomCache.evict(saved.getId());
        }
        if (realtimePublisher != null) {
            realtimePublisher.publishAuctionUpdate(
                    AuctionRealtimeUpdate.forStatusChange("AUCTION_CANCELLED", saved, now)
            );
        }

        log.info("Admin {} force-cancelled auction {} (prev status: {}) with reason: {}",
                adminId, auctionId, prevStatus, reason);

        return AuctionResponse.fromDomain(saved);
    }
}
