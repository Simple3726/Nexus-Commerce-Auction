package com.nexus.auction.worker;

import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.domain.event.AuctionPaymentTimeout;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Tiến trình ngầm xử lý các phiên đấu giá đã chốt người thắng (SETTLED) nhưng quá hạn 24h không thanh toán
 * (UC-AUC-04 1-EF, BR-14).
 * Chính sách dứt điểm: Chuyển thẳng phiên sang UNPAID (payment_status = 'TIMEOUT'), KHÔNG đôn người về nhì,
 * phát sự kiện auction.payment.timeout.v1 qua Outbox để hủy Order bên Commerce, giải phóng tồn kho bên Fulfillment
 * và trừ điểm uy tín của Winner bên User Service.
 */
@Component
public class AuctionPaymentTimeoutJob {

    private static final Logger log = LoggerFactory.getLogger(AuctionPaymentTimeoutJob.class);

    private final AuctionRepository auctionRepository;
    private final AuctionJpaRepository auctionJpaRepository;
    private final JdbcTemplate jdbcTemplate;
    private final DomainEventPublisher eventPublisher;
    private final DatabaseTimeProvider timeProvider;
    private final TransactionTemplate transactionTemplate;
    private final com.nexus.auction.application.port.in.AuctionDepositUseCase depositService;
    private AuctionRoomCache roomCache;

    @Autowired(required = false)
    public void setRoomCache(AuctionRoomCache roomCache) {
        this.roomCache = roomCache;
    }

    @Autowired
    public AuctionPaymentTimeoutJob(
            AuctionRepository auctionRepository,
            AuctionJpaRepository auctionJpaRepository,
            JdbcTemplate jdbcTemplate,
            DomainEventPublisher eventPublisher,
            DatabaseTimeProvider timeProvider,
            TransactionTemplate transactionTemplate,
            @Autowired(required = false) com.nexus.auction.application.port.in.AuctionDepositUseCase depositService
    ) {
        this.auctionRepository = auctionRepository;
        this.auctionJpaRepository = auctionJpaRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.eventPublisher = eventPublisher;
        this.timeProvider = timeProvider;
        this.transactionTemplate = transactionTemplate;
        this.depositService = depositService;
    }

    public AuctionPaymentTimeoutJob(
            AuctionRepository auctionRepository,
            AuctionJpaRepository auctionJpaRepository,
            JdbcTemplate jdbcTemplate,
            DomainEventPublisher eventPublisher,
            DatabaseTimeProvider timeProvider,
            TransactionTemplate transactionTemplate
    ) {
        this(auctionRepository, auctionJpaRepository, jdbcTemplate, eventPublisher, timeProvider, transactionTemplate, null);
    }

    @Scheduled(fixedDelayString = "${nexus.worker.payment-timeout-ms:2000}")
    public int processExpiredSettlements() {
        Instant dbNow = timeProvider.now();
        List<UUID> expiredIds = findExpiredSettledAuctionIds(dbNow);
        if (expiredIds.isEmpty()) {
            return 0;
        }

        int processedCount = 0;
        for (UUID auctionId : expiredIds) {
            if (expireSingleAuction(auctionId, dbNow)) {
                processedCount++;
            }
        }
        return processedCount;
    }

    public boolean expireSingleAuction(UUID auctionId, Instant dbNow) {
        try {
            Boolean result = transactionTemplate.execute(status -> doExpireSingleAuction(auctionId, dbNow));
            return Boolean.TRUE.equals(result);
        } catch (OptimisticLockingFailureException e) {
            log.debug("Concurrent update detected while expiring payment for auction {} (order.paid may have won)", auctionId);
            return false;
        } catch (Exception e) {
            log.error("Failed to process payment timeout for auction {}: {}", auctionId, e.getMessage(), e);
            return false;
        }
    }

    private boolean doExpireSingleAuction(UUID auctionId, Instant dbNow) {
        Optional<Auction> opt = auctionRepository.findById(auctionId);
        if (opt.isEmpty()) {
            return false;
        }

        Auction auction = opt.get();
        if (auction.getStatus() != AuctionStatus.SETTLED
                || auction.getPaymentStatus() != PaymentStatus.PENDING
                || auction.getPaymentDeadlineAt() == null
                || dbNow.isBefore(auction.getPaymentDeadlineAt())) {
            return false;
        }

        auction.markUnpaid(dbNow);
        Auction saved = auctionRepository.save(auction);

        AuctionPaymentTimeout timeoutEvent = new AuctionPaymentTimeout(
                saved.getId(),
                saved.getProductId(),
                saved.getSkuId(),
                saved.getSellerId(),
                saved.getWinnerId(),
                saved.getFinalPrice(),
                saved.getReservationId(),
                saved.getPaymentDeadlineAt(),
                dbNow
        );
        eventPublisher.publish("AUCTION", saved.getId().toString(), AuctionPaymentTimeout.TYPE, timeoutEvent);
        log.info("Marked auction [{}] as UNPAID due to payment timeout (winner=[{}], deadline=[{}])",
                saved.getId(), saved.getWinnerId(), saved.getPaymentDeadlineAt());

        // Q3: Tịch thu cọc của người thắng quá hạn và chuyển cho seller
        if (depositService != null && saved.isDepositRequired()) {
            try {
                depositService.forfeitDepositToSeller(saved.getId(), saved.getWinnerId(), saved.getSellerId(), saved.getDepositAmount());
            } catch (Exception ex) {
                log.error("Failed to forfeit deposit for unpaid auction {}: {}", saved.getId(), ex.getMessage());
            }
        }
        if (roomCache != null) {
            roomCache.evict(saved.getId());
        }
        return true;
    }

    private List<UUID> findExpiredSettledAuctionIds(Instant dbNow) {
        if (jdbcTemplate != null) {
            try {
                return jdbcTemplate.query(
                        """
                        SELECT id
                        FROM auctions
                        WHERE status = 'SETTLED'
                          AND payment_status = 'PENDING'
                          AND payment_deadline_at IS NOT NULL
                          AND payment_deadline_at <= ?
                        ORDER BY payment_deadline_at ASC
                        LIMIT 50
                        """,
                        (rs, rowNum) -> rs.getObject("id", UUID.class),
                        Timestamp.from(dbNow)
                );
            } catch (Exception ignored) {
                // Fallback sang JPA filter khi chạy unit test
            }
        }
        if (auctionJpaRepository != null) {
            return auctionJpaRepository.findAll().stream()
                    .filter(e -> e.getStatus() == AuctionStatus.SETTLED
                            && e.getPaymentStatus() == PaymentStatus.PENDING
                            && e.getPaymentDeadlineAt() != null
                            && !dbNow.isBefore(e.getPaymentDeadlineAt()))
                    .map(AuctionEntity::getId)
                    .toList();
        }
        return List.of();
    }
}
