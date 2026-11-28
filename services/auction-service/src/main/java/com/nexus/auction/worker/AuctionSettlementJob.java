package com.nexus.auction.worker;

import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.domain.event.AuctionFailed;
import com.nexus.auction.domain.event.AuctionSettled;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.BidJpaRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Tiến trình ngầm quyết toán các phiên đấu giá đã hết thời gian (end_time <= now)
 * theo UC-AUC-04, BR-13, E2 và SRS 3.5.3.4:
 * - Không tự tạo Order trực tiếp; chỉ phát sự kiện auction.settled.v1 (khi có người thắng)
 *   hoặc auction.failed.v1 (khi không có ai đặt giá) qua bảng outbox_event.
 * - Dùng giờ chuẩn từ PostgreSQL (DatabaseTimeProvider) kết hợp khóa lạc quan @Version (CAS)
 *   để chống xung đột biên với các lượt đặt giá Anti-Sniping ở mili-giây cuối cùng (E2).
 */
@Component
public class AuctionSettlementJob {

    private static final Logger log = LoggerFactory.getLogger(AuctionSettlementJob.class);

    private final AuctionJpaRepository auctionJpaRepository;
    private final AuctionRepository auctionRepository;
    private final BidJpaRepository bidJpaRepository;
    private final DomainEventPublisher eventPublisher;
    private final DatabaseTimeProvider timeProvider;
    private final TransactionTemplate transactionTemplate;
    private final Duration paymentDeadlineWindow;
    private final com.nexus.auction.application.port.in.AuctionDepositUseCase depositService;
    private com.nexus.auction.application.port.out.AuctionRealtimePublisher realtimePublisher;
    private AuctionRoomCache roomCache;

    @Autowired(required = false)
    public void setRealtimePublisher(com.nexus.auction.application.port.out.AuctionRealtimePublisher realtimePublisher) {
        this.realtimePublisher = realtimePublisher;
    }

    @Autowired(required = false)
    public void setRoomCache(AuctionRoomCache roomCache) {
        this.roomCache = roomCache;
    }

    @Autowired
    public AuctionSettlementJob(
            AuctionJpaRepository auctionJpaRepository,
            AuctionRepository auctionRepository,
            BidJpaRepository bidJpaRepository,
            DomainEventPublisher eventPublisher,
            DatabaseTimeProvider timeProvider,
            TransactionTemplate transactionTemplate,
            @Value("${nexus.auction.payment-deadline-hours:24}") long paymentDeadlineHours,
            @Autowired(required = false) com.nexus.auction.application.port.in.AuctionDepositUseCase depositService
    ) {
        this.auctionJpaRepository = auctionJpaRepository;
        this.auctionRepository = auctionRepository;
        this.bidJpaRepository = bidJpaRepository;
        this.eventPublisher = eventPublisher;
        this.timeProvider = timeProvider;
        this.transactionTemplate = transactionTemplate;
        this.paymentDeadlineWindow = Duration.ofHours(Math.max(1L, paymentDeadlineHours));
        this.depositService = depositService;
    }

    public AuctionSettlementJob(
            AuctionJpaRepository auctionJpaRepository,
            AuctionRepository auctionRepository,
            BidJpaRepository bidJpaRepository,
            DomainEventPublisher eventPublisher,
            DatabaseTimeProvider timeProvider,
            TransactionTemplate transactionTemplate,
            long paymentDeadlineHours
    ) {
        this(auctionJpaRepository, auctionRepository, bidJpaRepository, eventPublisher, timeProvider, transactionTemplate, paymentDeadlineHours, null);
    }

    @Scheduled(fixedDelayString = "${nexus.worker.settlement-ms:2000}")
    public int settleEndedAuctions() {
        Instant dbNow = timeProvider.now();
        List<AuctionEntity> dueEntities = auctionJpaRepository.findByStatusAndEndTimeLessThanEqual(
                AuctionStatus.ACTIVE,
                dbNow
        );
        if (dueEntities == null || dueEntities.isEmpty()) {
            return 0;
        }

        int settledCount = 0;
        for (AuctionEntity entity : dueEntities) {
            if (settleSingleAuction(entity.getId(), dbNow)) {
                settledCount++;
            }
        }
        return settledCount;
    }

    public boolean settleSingleAuction(UUID auctionId, Instant dbNow) {
        try {
            Boolean result = transactionTemplate.execute(status -> doSettleSingleAuction(auctionId, dbNow));
            return Boolean.TRUE.equals(result);
        } catch (OptimisticLockingFailureException e) {
            // E2: Một lượt placeBid ở mili-giây cuối đã gia hạn Anti-Sniping và tăng version -> rút lui an toàn
            log.debug("Boundary race detected while settling auction {} (anti-sniping or concurrent update won)", auctionId);
            return false;
        } catch (Exception e) {
            log.error("Failed to settle auction {}: {}", auctionId, e.getMessage(), e);
            return false;
        }
    }

    private boolean doSettleSingleAuction(UUID auctionId, Instant dbNow) {
        Optional<Auction> opt = auctionRepository.findById(auctionId);
        if (opt.isEmpty()) {
            return false;
        }

        Auction auction = opt.get();
        // E2 Guard: Kiểm tra lại trạng thái và end_time mới nhất từ DB trước khi chốt
        if (auction.getStatus() != AuctionStatus.ACTIVE || dbNow.isBefore(auction.getEndTime())) {
            return false;
        }

        auction.settle(dbNow, paymentDeadlineWindow);
        Auction saved = auctionRepository.save(auction);

        if (saved.getStatus() == AuctionStatus.SETTLED) {
            if (bidJpaRepository != null) {
                int updatedWinning = bidJpaRepository.updateStatusByAuctionId(saved.getId(), BidStatus.WINNING, BidStatus.WON);
                if (updatedWinning == 0) {
                    bidJpaRepository.updateStatusByAuctionId(saved.getId(), BidStatus.ACCEPTED, BidStatus.WON);
                }
            }

            AuctionSettled settledEvent = new AuctionSettled(
                    saved.getId(),
                    saved.getProductId(),
                    saved.getSkuId(),
                    saved.getSellerId(),
                    saved.getWinnerId(),
                    saved.getFinalPrice(),
                    saved.getBidCount(),
                    saved.getProductNameSnapshot(),
                    saved.getImageUrlSnapshot(),
                    saved.getReservationId(),
                    saved.getSettledAt(),
                    saved.getPaymentDeadlineAt()
            );
            eventPublisher.publish("AUCTION", saved.getId().toString(), AuctionSettled.TYPE, settledEvent);
            log.info("Settled auction [{}] with winner [{}] at finalPrice [{}], paymentDeadline [{}]",
                    saved.getId(), saved.getWinnerId(), saved.getFinalPrice(), saved.getPaymentDeadlineAt());

            if (depositService != null && saved.isDepositRequired()) {
                try {
                    depositService.releaseNonWinnerDeposits(saved.getId(), saved.getWinnerId());
                } catch (Exception ex) {
                    log.error("Failed to release non-winner deposits for settled auction {}: {}", saved.getId(), ex.getMessage());
                }
            }
        } else if (saved.getStatus() == AuctionStatus.FAILED) {
            AuctionFailed failedEvent = new AuctionFailed(
                    saved.getId(),
                    saved.getProductId(),
                    saved.getSkuId(),
                    saved.getSellerId(),
                    saved.getReservationId(),
                    saved.getSettledAt()
            );
            eventPublisher.publish("AUCTION", saved.getId().toString(), AuctionFailed.TYPE, failedEvent);
            log.info("Auction [{}] ended with status FAILED (reason: {}), inventory reservation [{}] marked for release",
                    saved.getId(), saved.getFailReason(), saved.getReservationId());

            if (depositService != null && saved.isDepositRequired()) {
                try {
                    depositService.releaseAllDeposits(saved.getId());
                } catch (Exception ex) {
                    log.error("Failed to release deposits for failed auction {}: {}", saved.getId(), ex.getMessage());
                }
            }
        }

        if (roomCache != null) {
            roomCache.evict(saved.getId());
        }

        if (realtimePublisher != null) {
            realtimePublisher.publishAuctionUpdate(new com.nexus.auction.application.dto.AuctionRealtimeUpdate(
                    saved.getStatus() == AuctionStatus.SETTLED ? "AUCTION_SETTLED" : "AUCTION_FAILED",
                    saved.getId(),
                    saved.getStatus().name(),
                    saved.getCurrentPrice(),
                    saved.minimumNextBid(),
                    saved.getBidCount(),
                    saved.getEndTime(),
                    0L,
                    saved.getExtensionCount(),
                    false,
                    null,
                    null
            ));
        }

        return true;
    }
}
