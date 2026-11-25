package com.nexus.auction.worker;

import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.port.out.ActivationEligibilityPort;
import com.nexus.auction.application.port.out.ActivationEligibilityPort.EligibilityResult;
import com.nexus.auction.application.port.out.AuctionRealtimePublisher;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.domain.event.AuctionCancelled;
import com.nexus.auction.domain.event.AuctionStarted;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Tiến trình ngầm tự động kích hoạt các phiên đấu giá từ SCHEDULED sang ACTIVE khi đến start_time
 * (UC-AUC-02, BR-06, SRS 3.5.1.5).
 * Trước khi mở phiên, kiểm tra lại Eligibility của SKU/Seller; nếu không còn hợp lệ thì tự động chuyển
 * sang CANCELLED (System Cancel), ghi đầy đủ 4 cột Audit và phát sự kiện nhả tồn kho.
 */
@Component
public class AuctionActivationJob {

    private static final Logger log = LoggerFactory.getLogger(AuctionActivationJob.class);

    private final AuctionJpaRepository auctionJpaRepository;
    private final AuctionRepository auctionRepository;
    private final ActivationEligibilityPort eligibilityPort;
    private final DomainEventPublisher eventPublisher;
    private final DatabaseTimeProvider timeProvider;
    private final TransactionTemplate transactionTemplate;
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

    public AuctionActivationJob(
            AuctionJpaRepository auctionJpaRepository,
            AuctionRepository auctionRepository,
            ActivationEligibilityPort eligibilityPort,
            DomainEventPublisher eventPublisher,
            DatabaseTimeProvider timeProvider,
            TransactionTemplate transactionTemplate
    ) {
        this.auctionJpaRepository = auctionJpaRepository;
        this.auctionRepository = auctionRepository;
        this.eligibilityPort = eligibilityPort;
        this.eventPublisher = eventPublisher;
        this.timeProvider = timeProvider;
        this.transactionTemplate = transactionTemplate;
    }

    @Scheduled(fixedDelayString = "${nexus.worker.activation-ms:2000}")
    public int activateDueAuctions() {
        Instant dbNow = timeProvider.now();
        List<AuctionEntity> dueEntities = auctionJpaRepository.findByStatusAndStartTimeLessThanEqual(
                AuctionStatus.SCHEDULED,
                dbNow
        );
        if (dueEntities == null || dueEntities.isEmpty()) {
            return 0;
        }

        int processedCount = 0;
        for (AuctionEntity entity : dueEntities) {
            if (processSingleAuction(entity.getId(), dbNow)) {
                processedCount++;
            }
        }
        return processedCount;
    }

    public boolean processSingleAuction(UUID auctionId, Instant dbNow) {
        try {
            Boolean result = transactionTemplate.execute(status -> doProcessSingleAuction(auctionId, dbNow));
            return Boolean.TRUE.equals(result);
        } catch (OptimisticLockingFailureException e) {
            log.debug("Concurrent update detected while activating auction {} (CAS safeguard)", auctionId);
            return false;
        } catch (Exception e) {
            log.error("Failed to process activation for auction {}: {}", auctionId, e.getMessage(), e);
            return false;
        }
    }

    private boolean doProcessSingleAuction(UUID auctionId, Instant dbNow) {
        Optional<Auction> opt = auctionRepository.findById(auctionId);
        if (opt.isEmpty()) {
            return false;
        }

        Auction auction = opt.get();
        if (auction.getStatus() != AuctionStatus.SCHEDULED || dbNow.isBefore(auction.getStartTime())) {
            return false;
        }

        EligibilityResult eligibility = eligibilityPort != null
                ? eligibilityPort.checkEligibility(auction)
                : EligibilityResult.ok();

        if (eligibility != null && !eligibility.eligible()) {
            String cancelReason = "System Cancel (SRS 3.5.1.5 Ineligible at activation): "
                    + (eligibility.reason() != null ? eligibility.reason() : "SKU/Seller không đủ điều kiện");
            AuctionStatus previousStatus = auction.getStatus();
            auction.cancel(auction.getSellerId(), cancelReason, true, dbNow);
            Auction saved = auctionRepository.save(auction);

            AuctionCancelled cancelledEvent = new AuctionCancelled(
                    saved.getId(),
                    saved.getProductId(),
                    saved.getSkuId(),
                    saved.getSellerId(),
                    saved.getReservationId(),
                    saved.getCancelledBy(),
                    saved.getCancelReason(),
                    Boolean.TRUE.equals(saved.getCancelledByAdmin()),
                    previousStatus,
                    saved.getWinnerId(),
                    saved.getCancelledAt()
            );
            eventPublisher.publish("AUCTION", saved.getId().toString(), AuctionCancelled.TYPE, cancelledEvent);
            if (roomCache != null) {
                roomCache.evict(saved.getId());
            }
            if (realtimePublisher != null) {
                realtimePublisher.publishAuctionUpdate(
                        AuctionRealtimeUpdate.forStatusChange("AUCTION_CANCELLED", saved, dbNow)
                );
            }
            log.info("Auto-cancelled ineligible scheduled auction [{}] for SKU [{}]: {}",
                    saved.getId(), saved.getSkuId(), cancelReason);
            return true;
        }

        auction.activate(dbNow);
        Auction saved = auctionRepository.save(auction);

        AuctionStarted startedEvent = new AuctionStarted(
                saved.getId(),
                saved.getProductId(),
                saved.getSkuId(),
                saved.getSellerId(),
                saved.getStartingPrice(),
                saved.getBidIncrement(),
                saved.getVisibility(),
                saved.getStartTime(),
                saved.getEndTime(),
                dbNow
        );
        eventPublisher.publish("AUCTION", saved.getId().toString(), AuctionStarted.TYPE, startedEvent);
        if (roomCache != null) {
            roomCache.evict(saved.getId());
        }
        if (realtimePublisher != null) {
            realtimePublisher.publishAuctionUpdate(
                    AuctionRealtimeUpdate.forStatusChange("AUCTION_STARTED", saved, dbNow)
            );
        }
        log.info("Activated auction [{}] for SKU [{}] at [{}]", saved.getId(), saved.getSkuId(), dbNow);
        return true;
    }
}
