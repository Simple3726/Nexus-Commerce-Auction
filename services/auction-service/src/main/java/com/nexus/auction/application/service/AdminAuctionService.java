package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.dto.AuctionResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.AdminAuctionUseCase;
import com.nexus.auction.application.port.out.AuctionRealtimePublisher;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.application.port.out.InventoryReservationPort;
import com.nexus.auction.domain.event.AuctionCancelled;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.common.exception.BusinessException;
import java.time.Clock;
import java.time.Instant;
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

    @Autowired
    public AdminAuctionService(
            AuctionRepository auctions,
            InventoryReservationPort inventoryPort,
            DomainEventPublisher events,
            Clock clock,
            @Autowired(required = false) AuctionDepositService depositService
    ) {
        this.auctions = auctions;
        this.inventoryPort = inventoryPort;
        this.events = events;
        this.clock = clock;
        this.depositService = depositService;
    }

    public AdminAuctionService(
            AuctionRepository auctions,
            InventoryReservationPort inventoryPort,
            DomainEventPublisher events,
            Clock clock
    ) {
        this(auctions, inventoryPort, events, clock, null);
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
        return PageResponse.from(page.map(AuctionResponse::fromDomain));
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
