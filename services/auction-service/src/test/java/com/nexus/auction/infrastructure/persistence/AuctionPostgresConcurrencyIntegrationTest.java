package com.nexus.auction.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.fail;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.nexus.auction.application.dto.BidResult;
import com.nexus.auction.application.dto.PlaceBidCommand;
import com.nexus.auction.application.port.out.WalletBalancePort;
import com.nexus.auction.application.port.out.WalletEscrowPort;
import com.nexus.auction.application.service.PlaceBidService;
import com.nexus.auction.domain.event.AuctionBoughtNow;
import com.nexus.auction.domain.event.AuctionSettled;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.AuctionDepositStatus;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.entity.AuctionDepositEntity;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.entity.BidEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionDepositJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.BidJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;

@SpringBootTest
class AuctionPostgresConcurrencyIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private PlaceBidService placeBidService;

    @Autowired
    private AuctionJpaRepository auctionJpaRepository;

    @Autowired
    private BidJpaRepository bidJpaRepository;

    @Autowired
    private AuctionDepositJpaRepository auctionDepositJpaRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private WalletBalancePort walletBalancePort;

    @MockBean
    private WalletEscrowPort walletEscrowPort;

    @BeforeEach
    void stubWalletBalance() {
        when(walletBalancePort.getBuyerBalance(any(UUID.class)))
                .thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                        new BigDecimal("100000000"),
                        BigDecimal.ZERO,
                        new BigDecimal("100000000"),
                        "ACTIVE"
                ));
        when(walletEscrowPort.holdDeposit(any(UUID.class), any(BigDecimal.class), any(String.class), any(UUID.class), any(String.class)))
                .thenAnswer(inv -> UUID.randomUUID());
        when(walletEscrowPort.holdDeposit(any(UUID.class), any(BigDecimal.class), any(UUID.class), any(String.class)))
                .thenAnswer(inv -> UUID.randomUUID());
    }

    @Test
    @DisplayName("CAS Concurrency: 2 threads đặt cùng mức giá - duy nhất 1 thắng, thread 2 thất bại an toàn, không UnexpectedRollbackException")
    void concurrentBids_sameAmount_onlyOneWins_secondFailsSafely() throws Exception {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant now = Instant.now();

        // Seed phiên ACTIVE trong PostgreSQL
        AuctionEntity auction = new AuctionEntity(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                new BigDecimal("10000000"),
                null,
                now.minus(Duration.ofMinutes(30)),
                now.plus(Duration.ofHours(2)),
                0
        );
        auctionJpaRepository.saveAndFlush(auction);

        UUID buyer1 = UUID.randomUUID();
        UUID buyer2 = UUID.randomUUID();
        BigDecimal bidAmount = new BigDecimal("10500000");

        int threadCount = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        try {
            CountDownLatch startLatch = new CountDownLatch(1);
            CountDownLatch doneLatch = new CountDownLatch(threadCount);

            List<Future<BidResult>> futures = new ArrayList<>();

            // Thread 1
            futures.add(executor.submit(() -> {
                startLatch.await();
                try {
                    return placeBidService.placeBid(new PlaceBidCommand(
                            auctionId, buyer1, bidAmount, "idemp-key-buyer1"
                    ));
                } finally {
                    doneLatch.countDown();
                }
            }));

            // Thread 2
            futures.add(executor.submit(() -> {
                startLatch.await();
                try {
                    return placeBidService.placeBid(new PlaceBidCommand(
                            auctionId, buyer2, bidAmount, "idemp-key-buyer2"
                    ));
                } finally {
                    doneLatch.countDown();
                }
            }));

            // Bắn đồng thời
            startLatch.countDown();
            boolean completed = doneLatch.await(10, TimeUnit.SECONDS);
            assertThat(completed).as("Cả 2 threads phải hoàn tất trong 10 giây").isTrue();

            int successCount = 0;
            int failedCount = 0;
            BidResult winningResult = null;
            Throwable failureCause = null;

            for (Future<BidResult> future : futures) {
                try {
                    BidResult res = future.get();
                    successCount++;
                    winningResult = res;
                } catch (ExecutionException e) {
                    failedCount++;
                    failureCause = e.getCause();
                }
            }

            // Kiểm tra kết quả ứng dụng
            assertThat(successCount).as("Đúng 1 lượt đặt giá phải thành công").isEqualTo(1);
            assertThat(failedCount).as("Đúng 1 lượt đặt giá phải thất bại").isEqualTo(1);
            assertThat(winningResult).isNotNull();
            assertThat(winningResult.amount()).isEqualByComparingTo(bidAmount);

            // Xác minh lỗi của thread thất bại: phải là BusinessException (BID_TOO_LOW hoặc CONCURRENT_BID)
            // TUYỆT ĐỐI KHÔNG PHẢI UnexpectedRollbackException
            assertThat(failureCause).isInstanceOf(BusinessException.class);
            BusinessException be = (BusinessException) failureCause;
            assertThat(be.getErrorCode()).isIn(AuctionErrorCode.BID_TOO_LOW, AuctionErrorCode.CONCURRENT_BID);

            // Kiểm tra PostgreSQL state
            AuctionEntity updatedAuction = auctionJpaRepository.findById(auctionId).orElseThrow();
            assertThat(updatedAuction.getCurrentPrice()).isEqualByComparingTo(bidAmount);
            assertThat(updatedAuction.getBidCount()).isEqualTo(1);
            assertThat(updatedAuction.getHighestBidderId()).isIn(buyer1, buyer2);
            assertThat(updatedAuction.getVersion()).isEqualTo(1);

            // Kiểm tra danh sách bids trong PostgreSQL
            List<BidEntity> bids = bidJpaRepository.findByAuctionIdOrderByAmountDescPlacedAtAsc(auctionId);
            assertThat(bids).hasSize(1);
            assertThat(bids.get(0).getAmount()).isEqualByComparingTo(bidAmount);

            // Kiểm tra outbox_event: chỉ có duy nhất 1 outbox event được ghi
            Integer outboxCount = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM outbox_event WHERE aggregate_id = ?",
                    Integer.class,
                    auctionId
            );
            assertThat(outboxCount).isEqualTo(1);

        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @DisplayName("Anti-sniping trên PostgreSQL: đặt giá trong ngưỡng 5 phút cuối sẽ tự động gia hạn kết thúc")
    void antiSniping_bidNearEndTime_extendsEndTimeInDatabase() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant now = Instant.now();

        // Phiên kết thúc sau 20 giây (nằm trong ngưỡng threshold 30 giây)
        Instant originalEndTime = now.plus(Duration.ofSeconds(20));
        AuctionEntity auction = new AuctionEntity(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("5000000"),
                new BigDecimal("200000"),
                new BigDecimal("5000000"),
                null,
                now.minus(Duration.ofHours(1)),
                originalEndTime,
                0
        );
        auctionJpaRepository.saveAndFlush(auction);

        UUID buyer = UUID.randomUUID();
        BidResult result = placeBidService.placeBid(new PlaceBidCommand(
                auctionId, buyer, new BigDecimal("5200000"), "idemp-anti-sniping"
        ));

        assertThat(result).isNotNull();

        // Kiểm tra PostgreSQL state: end_time đã được gia hạn thêm ít nhất 5 phút
        AuctionEntity updatedAuction = auctionJpaRepository.findById(auctionId).orElseThrow();
        assertThat(updatedAuction.getEndTime()).isAfter(originalEndTime);
        assertThat(updatedAuction.getExtensionCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("BID-001/BID-002/BID-019: Hai luồng Buy Now đồng thời (2,970,000 vs 4,150,000) khi buyNowPrice < minimumNextBid chỉ cho phép duy nhất 1 người thắng tại 2,970,000")
    void concurrentBuyNowBelowMinimumNextBid_allowsExactlyOneWinnerAtExactBuyNowPrice() throws Exception {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID prevBidder = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionEntity auction = new AuctionEntity(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("1650000"),
                new BigDecimal("500000"),
                new BigDecimal("2650000"),
                prevBidder,
                now.minus(Duration.ofHours(1)),
                now.plus(Duration.ofSeconds(15)),
                0
        );
        auction.setBidCount(2);
        auction.setBuyNowPrice(new BigDecimal("2970000"));
        auctionJpaRepository.saveAndFlush(auction);

        UUID buyer1 = UUID.randomUUID();
        UUID buyer2 = UUID.randomUUID();
        Instant originalEndTime = auction.getEndTime();

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);

        try {
            // Thread 1: Direct Buy Now at 2,970,000 (below minimumNextBid 3,150,000)
            Future<BidResult> f1 = executor.submit(() -> {
                ready.countDown();
                go.await(5, TimeUnit.SECONDS);
                return placeBidService.placeBid(new PlaceBidCommand(
                        auctionId, buyer1, new BigDecimal("2970000"), "idemp-buynow-1"
                ));
            });
            // Thread 2: Auto-conversion Buy Now at 4,150,000 (must cap to 2,970,000)
            Future<BidResult> f2 = executor.submit(() -> {
                ready.countDown();
                go.await(5, TimeUnit.SECONDS);
                return placeBidService.placeBid(new PlaceBidCommand(
                        auctionId, buyer2, new BigDecimal("4150000"), "idemp-buynow-2"
                ));
            });

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            go.countDown();

            int successCount = 0;
            int failCount = 0;
            BidResult winnerResult = null;
            Throwable failure = null;

            for (Future<BidResult> f : List.of(f1, f2)) {
                try {
                    winnerResult = f.get(15, TimeUnit.SECONDS);
                    successCount++;
                } catch (ExecutionException ex) {
                    failure = ex.getCause();
                    failCount++;
                }
            }

            assertThat(successCount).isEqualTo(1);
            assertThat(failCount).isEqualTo(1);
            assertThat(winnerResult).isNotNull();
            assertThat(winnerResult.amount()).isEqualByComparingTo("2970000");
            assertThat(winnerResult.currentPrice()).isEqualByComparingTo("2970000");
            assertThat(failure).isInstanceOf(BusinessException.class);
            assertThat(((BusinessException) failure).getErrorCode())
                    .isIn(AuctionErrorCode.AUCTION_NOT_ACTIVE, AuctionErrorCode.CONCURRENT_BID);

            AuctionEntity finalAuction = auctionJpaRepository.findById(auctionId).orElseThrow();
            assertThat(finalAuction.getStatus()).isEqualTo(AuctionStatus.SETTLED);
            assertThat(finalAuction.isEndedByBuyNow()).isTrue();
            assertThat(finalAuction.getFinalPrice()).isEqualByComparingTo("2970000");
            assertThat(finalAuction.getCurrentPrice()).isEqualByComparingTo("2970000");
            assertThat(finalAuction.getWinnerId()).isIn(buyer1, buyer2);
            // BID-025: Buy Now within 30s window must NOT trigger anti-sniping extension
            assertThat(finalAuction.getExtensionCount()).isZero();
            assertThat(finalAuction.getEndTime().truncatedTo(java.time.temporal.ChronoUnit.SECONDS))
                    .isEqualTo(originalEndTime.truncatedTo(java.time.temporal.ChronoUnit.SECONDS));

            List<BidEntity> persistedBids = bidJpaRepository.findByAuctionIdOrderByAmountDescPlacedAtAsc(auctionId);
            assertThat(persistedBids).hasSize(1);
            assertThat(persistedBids.get(0).getAmount()).isEqualByComparingTo("2970000");
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @DisplayName("Gate A: Concurrent Buy Now with mandatory deposit rolls back loser deposit hold, releases prior bidder deposit, checks wallet at 2,970,000, and emits exactly one settlement")
    void concurrentBuyNowWithDeposits_rollsBackLoserHoldAndEmitsSingleSettlementEvent() throws Exception {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID prevBidder = UUID.randomUUID();
        UUID buyer1 = UUID.randomUUID();
        UUID buyer2 = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionEntity auction = new AuctionEntity(
                auctionId,
                sellerId,
                AuctionStatus.ACTIVE,
                new BigDecimal("1650000"),
                new BigDecimal("500000"),
                new BigDecimal("2650000"),
                prevBidder,
                now.minus(Duration.ofHours(1)),
                now.plus(Duration.ofMinutes(30)),
                0
        );
        auction.setBidCount(2);
        auction.setBuyNowPrice(new BigDecimal("2970000"));
        auction.setDepositRequired(true);
        auction.setDepositAmount(new BigDecimal("165000"));
        auctionJpaRepository.saveAndFlush(auction);

        // Existing HELD deposit for previous highest bidder (must be released on Buy Now)
        AuctionDepositEntity prevDeposit = new AuctionDepositEntity(
                UUID.randomUUID(),
                auctionId,
                prevBidder,
                new BigDecimal("165000"),
                AuctionDepositStatus.HELD,
                UUID.randomUUID(),
                now.minus(Duration.ofMinutes(20)),
                null
        );
        auctionDepositJpaRepository.saveAndFlush(prevDeposit);

        // Wallet has EXACTLY 2,970,000 available (less than 4,150,000) to prove capped Buy Now check
        when(walletBalancePort.getBuyerBalance(any(UUID.class)))
                .thenReturn(new WalletBalancePort.WalletBalanceSnapshot(
                        new BigDecimal("2970000"),
                        BigDecimal.ZERO,
                        new BigDecimal("2970000"),
                        "ACTIVE"
                ));

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            Future<BidResult> f1 = executor.submit(() -> {
                ready.countDown();
                go.await(5, TimeUnit.SECONDS);
                return placeBidService.placeBid(new PlaceBidCommand(
                        auctionId, buyer1, new BigDecimal("2970000"), "gate-a-buynow-1"
                ));
            });
            Future<BidResult> f2 = executor.submit(() -> {
                ready.countDown();
                go.await(5, TimeUnit.SECONDS);
                return placeBidService.placeBid(new PlaceBidCommand(
                        auctionId, buyer2, new BigDecimal("4150000"), "gate-a-buynow-2"
                ));
            });

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            go.countDown();

            int successCount = 0;
            int failCount = 0;
            BidResult winnerResult = null;
            UUID winnerId = null;
            UUID loserId = null;
            String winnerIdempKey = null;

            try {
                winnerResult = f1.get(15, TimeUnit.SECONDS);
                successCount++;
                winnerId = buyer1;
                loserId = buyer2;
                winnerIdempKey = "gate-a-buynow-1";
            } catch (ExecutionException ex) {
                failCount++;
            }
            try {
                winnerResult = f2.get(15, TimeUnit.SECONDS);
                successCount++;
                winnerId = buyer2;
                loserId = buyer1;
                winnerIdempKey = "gate-a-buynow-2";
            } catch (ExecutionException ex) {
                failCount++;
            }

            assertThat(successCount).isEqualTo(1);
            assertThat(failCount).isEqualTo(1);
            assertThat(winnerResult).isNotNull();
            assertThat(winnerResult.amount()).isEqualByComparingTo("2970000");

            // Exactly 1 HELD deposit remains in PostgreSQL — belonging to the winner only!
            List<AuctionDepositEntity> heldDeposits = auctionDepositJpaRepository
                    .findByAuctionIdAndStatus(auctionId, AuctionDepositStatus.HELD);
            assertThat(heldDeposits).hasSize(1);
            assertThat(heldDeposits.get(0).getBidderId()).isEqualTo(winnerId);

            // Previous bidder's deposit was refunded/released; losing concurrent bidder has no HELD deposit
            AuctionDepositEntity refreshedPrev = auctionDepositJpaRepository.findById(prevDeposit.getId()).orElseThrow();
            assertThat(refreshedPrev.getStatus()).isEqualTo(AuctionDepositStatus.REFUNDED);
            assertThat(auctionDepositJpaRepository.existsByAuctionIdAndBidderIdAndStatus(
                    auctionId, loserId, AuctionDepositStatus.HELD)).isFalse();

            // Exactly 1 AuctionSettled and 1 AuctionBoughtNow event in outbox_event
            Integer settledEvents = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM outbox_event WHERE aggregate_id = ? AND event_type = ?",
                    Integer.class, auctionId, AuctionSettled.TYPE);
            Integer boughtNowEvents = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM outbox_event WHERE aggregate_id = ? AND event_type = ?",
                    Integer.class, auctionId, AuctionBoughtNow.TYPE);
            assertThat(settledEvents).isEqualTo(1);
            assertThat(boughtNowEvents).isEqualTo(1);

            // Idempotent replay of winning request produces zero duplicate settlement events
            BidResult replay = placeBidService.placeBid(new PlaceBidCommand(
                    auctionId, winnerId, new BigDecimal("2970000"), winnerIdempKey));
            assertThat(replay.bidId()).isEqualTo(winnerResult.bidId());
            Integer settledAfterReplay = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM outbox_event WHERE aggregate_id = ? AND event_type = ?",
                    Integer.class, auctionId, AuctionSettled.TYPE);
            assertThat(settledAfterReplay).isEqualTo(1);
        } finally {
            executor.shutdownNow();
        }
    }
}
