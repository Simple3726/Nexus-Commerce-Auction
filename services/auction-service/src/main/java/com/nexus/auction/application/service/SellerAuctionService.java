package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.CreateSellerAuctionCommand;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.SellerDashboardDto;
import com.nexus.auction.application.dto.UpdateSellerAuctionCommand;
import com.nexus.auction.application.port.in.SellerAuctionUseCase;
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
import com.nexus.auction.domain.model.AuctionSlugGenerator;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SellerAuctionService implements SellerAuctionUseCase {

    private static final Logger log = LoggerFactory.getLogger(SellerAuctionService.class);

    private final AuctionRepository auctions;
    private final CatalogOwnershipPort catalogPort;
    private final InventoryReservationPort inventoryPort;
    private final DomainEventPublisher events;
    private final Clock clock;
    private final com.nexus.auction.application.port.in.AuctionDepositUseCase depositService;

    private final long minDurationMinutes;
    private final long maxDurationHours;
    private final int maxActiveAuctions;
    private AuctionRealtimePublisher realtimePublisher;
    private AuctionRoomCache roomCache;
    private SellerProfilePort sellerProfilePort;

    @Autowired(required = false)
    public void setRealtimePublisher(AuctionRealtimePublisher realtimePublisher) {
        this.realtimePublisher = realtimePublisher;
    }

    @Autowired(required = false)
    public void setRoomCache(AuctionRoomCache roomCache) {
        this.roomCache = roomCache;
    }

    @Autowired(required = false)
    public void setSellerProfilePort(SellerProfilePort sellerProfilePort) {
        this.sellerProfilePort = sellerProfilePort;
    }

    @Autowired
    public SellerAuctionService(
            AuctionRepository auctions,
            CatalogOwnershipPort catalogPort,
            InventoryReservationPort inventoryPort,
            DomainEventPublisher events,
            Clock clock,
            @Value("${nexus.auction.min-duration-minutes:${AUCTION_MIN_DURATION_MINUTES:60}}") long minDurationMinutes,
            @Value("${nexus.auction.max-duration-hours:${AUCTION_MAX_DURATION_HOURS:168}}") long maxDurationHours,
            @Value("${nexus.auction.max-active-auctions-per-seller:${MAX_ACTIVE_AUCTIONS_PER_SELLER:5}}") int maxActiveAuctions,
            @Autowired(required = false) com.nexus.auction.application.port.in.AuctionDepositUseCase depositService
    ) {
        this.auctions = auctions;
        this.catalogPort = catalogPort;
        this.inventoryPort = inventoryPort;
        this.events = events;
        this.clock = clock;
        this.minDurationMinutes = minDurationMinutes;
        this.maxDurationHours = maxDurationHours;
        this.maxActiveAuctions = maxActiveAuctions;
        this.depositService = depositService;
    }

    public SellerAuctionService(
            AuctionRepository auctions,
            CatalogOwnershipPort catalogPort,
            InventoryReservationPort inventoryPort,
            DomainEventPublisher events,
            Clock clock,
            long minDurationMinutes,
            long maxDurationHours,
            int maxActiveAuctions
    ) {
        this(auctions, catalogPort, inventoryPort, events, clock, minDurationMinutes, maxDurationHours, maxActiveAuctions, null);
    }

    @Override
    @Transactional
    public AuctionResponse createAuction(UUID sellerId, CreateSellerAuctionCommand cmd) {
        Objects.requireNonNull(sellerId, "sellerId is required");
        Objects.requireNonNull(cmd, "command is required");

        Instant now = clock.instant();

        // BR-01: 1 SKU chỉ có tối đa 1 phiên mở (SCHEDULED hoặc ACTIVE)
        boolean skuOpen = auctions.existsOpenAuctionBySkuId(cmd.skuId());
        Auction.validateSkuExclusivity(skuOpen);

        // BR-02: Giới hạn số phiên đang mở của Seller
        long currentOpenCount = auctions.countOpenAuctionsBySellerId(sellerId);
        Auction.validateSellerActiveLimit(currentOpenCount, maxActiveAuctions);

        // Kiểm tra tính hợp lệ về giá và thời lượng
        Auction.validatePriceAndDuration(
                cmd.startingPrice(),
                cmd.bidIncrement(),
                cmd.startTime(),
                cmd.endTime(),
                minDurationMinutes,
                maxDurationHours
        );

        // Xác thực quyền sở hữu SKU từ Catalog Service và lấy canonical IDs + snapshot
        var snapshot = catalogPort.verifyOwnershipAndGetSnapshot(
                sellerId,
                cmd.productId(),
                cmd.skuId(),
                cmd.productName(),
                cmd.imageUrl()
        );
        UUID resolvedProductId = snapshot.productId() != null ? snapshot.productId() : cmd.productId();
        UUID resolvedSkuId = snapshot.skuId() != null ? snapshot.skuId() : cmd.skuId();
        if (!Objects.equals(resolvedSkuId, cmd.skuId())) {
            Auction.validateSkuExclusivity(auctions.existsOpenAuctionBySkuId(resolvedSkuId));
        }

        // Khóa tồn kho bên Fulfillment Service
        long ttlSeconds = Math.max(3600L, Duration.between(now, cmd.endTime()).getSeconds() + 24 * 3600 + 15 * 60);
        UUID auctionId = UUID.randomUUID();
        var resResult = inventoryPort.reserveInventory(resolvedSkuId, auctionId, 1, ttlSeconds);
        String reservationId = resResult.reservationId();

        BigDecimal mandatoryDeposit = Auction.calculateMandatoryDeposit(cmd.startingPrice());

        Auction auction = Auction.create(
                auctionId,
                resolvedProductId,
                resolvedSkuId,
                sellerId,
                snapshot.productName(),
                snapshot.imageUrl(),
                cmd.startingPrice(),
                cmd.bidIncrement(),
                cmd.visibility(),
                cmd.startTime(),
                cmd.endTime(),
                Auction.DEFAULT_MAX_EXTENSIONS,
                reservationId,
                cmd.allowedBidderIds(),
                false,
                currentOpenCount,
                minDurationMinutes,
                maxDurationHours,
                maxActiveAuctions,
                cmd.buyNowPrice(),
                cmd.reservePrice(),
                Boolean.TRUE,
                mandatoryDeposit,
                now
        );

        String sellerNameSnapshot = snapshot.sellerName();
        if ((sellerNameSnapshot == null || sellerNameSnapshot.isBlank()) && sellerProfilePort != null) {
            try {
                var sellerNames = sellerProfilePort.getSellerNamesByIds(List.of(sellerId));
                if (sellerNames != null) {
                    sellerNameSnapshot = sellerNames.get(sellerId);
                }
            } catch (Exception ex) {
                log.warn("Best-effort seller profile lookup failed while creating auction for sellerId={}: {}",
                        sellerId, ex.getMessage());
            }
        }
        auction.applyProductSellerSnapshot(
                snapshot.productDescription(),
                snapshot.productCondition(),
                snapshot.categoryName(),
                snapshot.skuCode(),
                snapshot.variantName(),
                snapshot.imageUrls(),
                sellerNameSnapshot,
                snapshot.sellerAvatarUrl(),
                snapshot.sellerStoreId()
        );

        if (cmd.inspectionCertificate() != null && !cmd.inspectionCertificate().isEmpty()) {
            auction.setCertificate(cmd.inspectionCertificate().toDomain());
        }

        String slug = AuctionSlugGenerator.generateUniqueSlug(
                snapshot.productName(),
                auctionId,
                auctions::existsBySlug
        );
        auction.setSlug(slug);

        Auction saved;
        try {
            saved = auctions.save(auction);
        } catch (Exception ex) {
            // Quy tắc bù trừ E4 (Compensation): Nếu lưu DB thất bại, lập tức nhả kho đã giữ
            log.error("Lưu phiên đấu giá thất bại vào DB, thực hiện bù trừ nhả kho reservationId={}: {}",
                    reservationId, ex.getMessage());
            inventoryPort.releaseReservation(reservationId, resolvedSkuId, auctionId, "AUCTION_CREATION_FAILED_COMPENSATION");
            throw ex;
        }

        // Phát sự kiện domain auction.created.v1 qua Transactional Outbox
        AuctionCreated createdEvent = new AuctionCreated(
                saved.getId(),
                saved.getProductId(),
                saved.getSkuId(),
                saved.getSellerId(),
                saved.getStartingPrice(),
                saved.getBidIncrement(),
                saved.getVisibility(),
                saved.getStartTime(),
                saved.getEndTime(),
                saved.getReservationId(),
                now
        );
        events.publish("Auction", saved.getId().toString(), AuctionCreated.TYPE, createdEvent);

        return AuctionResponse.fromDomain(
                saved,
                saved.getProductNameSnapshot(),
                saved.getImageUrlSnapshot(),
                saved.getSellerNameSnapshot(),
                saved.getSkuCodeSnapshot()
        );
    }

    @Override
    @Transactional
    public AuctionResponse updateAuction(UUID sellerId, UUID auctionId, UpdateSellerAuctionCommand cmd) {
        Objects.requireNonNull(sellerId, "sellerId is required");
        Objects.requireNonNull(auctionId, "auctionId is required");
        Objects.requireNonNull(cmd, "command is required");

        Instant now = clock.instant();
        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!Objects.equals(auction.getSellerId(), sellerId)) {
            throw new BusinessException(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP);
        }

        BigDecimal effectiveStartPrice = cmd.startingPrice() != null ? cmd.startingPrice() : auction.getStartingPrice();
        BigDecimal mandatoryDeposit = Auction.calculateMandatoryDeposit(effectiveStartPrice);

        // BR-05: Chỉ cho phép cập nhật khi status == SCHEDULED và bid_count == 0
        auction.configure(
                cmd.startingPrice(),
                cmd.bidIncrement(),
                cmd.startTime(),
                cmd.endTime(),
                cmd.visibility(),
                cmd.allowedBidderIds(),
                cmd.buyNowPrice(),
                cmd.reservePrice(),
                Boolean.TRUE,
                mandatoryDeposit,
                minDurationMinutes,
                maxDurationHours,
                now
        );

        if (cmd.inspectionCertificate() != null) {
            if (auction.getCertificate() != null) {
                auction.setCertificate(auction.getCertificate().merge(cmd.inspectionCertificate().toDomain()));
            } else if (!cmd.inspectionCertificate().isEmpty()) {
                auction.setCertificate(cmd.inspectionCertificate().toDomain());
            }
        }

        Auction saved = auctions.save(auction);

        AuctionUpdated updatedEvent = new AuctionUpdated(
                saved.getId(),
                saved.getStartingPrice(),
                saved.getBidIncrement(),
                saved.getStartTime(),
                saved.getEndTime(),
                saved.getVisibility(),
                now
        );
        events.publish("Auction", saved.getId().toString(), AuctionUpdated.TYPE, updatedEvent);
        if (roomCache != null) {
            roomCache.evict(saved.getId());
        }

        return AuctionResponse.fromDomain(saved);
    }

    @Override
    @Transactional
    public AuctionResponse cancelAuction(UUID sellerId, UUID auctionId, String reason) {
        Objects.requireNonNull(sellerId, "sellerId is required");
        Objects.requireNonNull(auctionId, "auctionId is required");

        Instant now = clock.instant();
        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!Objects.equals(auction.getSellerId(), sellerId)) {
            throw new BusinessException(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP);
        }

        AuctionStatus prevStatus = auction.getStatus();
        // BR-12 & E6: Seller hủy phiên (chặn nếu đã có người đặt giá)
        auction.cancelBySeller(sellerId, reason, now);

        Auction saved = auctions.save(auction);

        // Nhả kho đã giữ bên Fulfillment
        inventoryPort.releaseReservation(
                saved.getReservationId(),
                saved.getSkuId(),
                saved.getId(),
                reason != null ? reason : "SELLER_CANCELLED"
        );

        AuctionCancelled cancelledEvent = new AuctionCancelled(
                saved.getId(),
                saved.getProductId(),
                saved.getSkuId(),
                saved.getSellerId(),
                saved.getReservationId(),
                sellerId,
                reason,
                false,
                prevStatus,
                saved.getWinnerId(),
                now
        );
        events.publish("Auction", saved.getId().toString(), AuctionCancelled.TYPE, cancelledEvent);

        if (depositService != null && saved.isDepositRequired()) {
            try {
                depositService.releaseAllDeposits(saved.getId());
            } catch (Exception ex) {
                log.error("Failed to release deposits on seller cancellation for auction {}: {}", saved.getId(), ex.getMessage());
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

        return AuctionResponse.fromDomain(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AuctionResponse> listSellerAuctions(
            UUID sellerId,
            AuctionStatus status,
            String keyword,
            Pageable pageable
    ) {
        Objects.requireNonNull(sellerId, "sellerId is required");
        Page<Auction> page = auctions.findBySellerWithFilters(sellerId, status, keyword, pageable);
        return PageResponse.from(page.map(AuctionResponse::fromDomain));
    }

    @Override
    @Transactional(readOnly = true)
    public SellerDashboardDto getSellerDashboard(UUID sellerId) {
        Objects.requireNonNull(sellerId, "sellerId is required");

        List<Object[]> rows = auctions.getSellerStatsGroupedByStatus(sellerId);

        long totalAuctions = 0L;
        long scheduledCount = 0L;
        long activeCount = 0L;
        long settledCount = 0L;
        long completedCount = 0L;
        long cancelledCount = 0L;
        long unpaidCount = 0L;
        long failedCount = 0L;
        long totalBids = 0L;
        BigDecimal completedRevenue = BigDecimal.ZERO;
        BigDecimal activeProjectedValue = BigDecimal.ZERO;

        for (Object[] row : rows) {
            AuctionStatus status = (AuctionStatus) row[0];
            long count = ((Number) row[1]).longValue();
            long bids = ((Number) row[2]).longValue();
            BigDecimal sumFinalPrice = row[3] != null ? new BigDecimal(row[3].toString()) : BigDecimal.ZERO;
            BigDecimal sumCurrentPrice = row[4] != null ? new BigDecimal(row[4].toString()) : BigDecimal.ZERO;

            totalAuctions += count;
            totalBids += bids;

            switch (status) {
                case SCHEDULED -> scheduledCount += count;
                case ACTIVE -> {
                    activeCount += count;
                    activeProjectedValue = activeProjectedValue.add(sumCurrentPrice);
                }
                case SETTLED -> {
                    settledCount += count;
                    activeProjectedValue = activeProjectedValue.add(sumCurrentPrice);
                }
                case COMPLETED -> {
                    completedCount += count;
                    completedRevenue = completedRevenue.add(sumFinalPrice);
                }
                case CANCELLED -> cancelledCount += count;
                case UNPAID -> unpaidCount += count;
                case FAILED -> failedCount += count;
            }
        }

        return new SellerDashboardDto(
                totalAuctions,
                scheduledCount,
                activeCount,
                settledCount,
                completedCount,
                cancelledCount,
                unpaidCount,
                failedCount,
                totalBids,
                completedRevenue,
                activeProjectedValue
        );
    }
}
