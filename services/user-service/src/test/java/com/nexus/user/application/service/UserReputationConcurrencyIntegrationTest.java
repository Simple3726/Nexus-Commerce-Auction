package com.nexus.user.application.service;

import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.ReputationHistoryRepository;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.port.UserReviewRepository;
import com.nexus.user.domain.model.ReputationHistory;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.persistence.AbstractPostgresIntegrationTest;
import com.nexus.user.infrastructure.persistence.ReputationHistoryRepositoryAdapter;
import com.nexus.user.infrastructure.persistence.UserRepositoryAdapter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@Import({
        ReputationServiceImpl.class,
        UserRepositoryAdapter.class,
        ReputationHistoryRepositoryAdapter.class
})
class UserReputationConcurrencyIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private ReputationService reputationService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ReputationHistoryRepository historyRepository;

    @MockBean
    private UserReviewRepository reviewRepository;

    @MockBean
    private DomainEventPublisher eventPublisher;

    @MockBean
    private AdminAuditLogService auditLogService;

    private UUID testUserId;

    @BeforeEach
    void setUpUser() {
        User admin = User.builder()
                .id(UUID.fromString("0c11b6db-53ea-4646-9034-5d327b77553c"))
                .fullName("System Administrator")
                .email("admin." + UUID.randomUUID() + "@nexus.vn")
                .passwordHash("$2a$10$dummyAdminHashForTesting")
                .role("ADMIN")
                .reputationScore(100)
                .auctionsWon(0)
                .totalTx(0)
                .status("ACTIVE")
                .active(true)
                .build();
        userRepository.save(admin);

        User user = User.builder()
                .fullName("Auction Penalty Test User")
                .email("penalty.test." + UUID.randomUUID() + "@nexus.vn")
                .passwordHash("$2a$10$dummyHashForTestingConcurrencyIdempotency")
                .role("BUYER")
                .reputationScore(100)
                .auctionsWon(0)
                .totalTx(0)
                .status("ACTIVE")
                .active(true)
                .build();
        User saved = userRepository.save(user);
        testUserId = saved.getId();
    }

    @Test
    @DisplayName("BE2-05: Real PostgreSQL Concurrency - 8 concurrent threads executing applyAuctionTimeoutPenalty for same auction results in exactly ONE penalty application")
    void concurrentAuctionTimeoutPenalty_exactOnePenaltyApplied() throws Exception {
        int threadCount = 8;
        String auctionId = "AUC-CONCUR-" + UUID.randomUUID();
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch readyLatch = new CountDownLatch(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger duplicateCount = new AtomicInteger(0);

        for (int i = 0; i < threadCount; i++) {
            executor.submit(() -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    boolean applied = reputationService.applyAuctionTimeoutPenalty(
                            testUserId, 10, auctionId, "Quá hạn thanh toán 24h"
                    );
                    if (applied) {
                        successCount.incrementAndGet();
                    } else {
                        duplicateCount.incrementAndGet();
                    }
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            });
        }

        readyLatch.await(5, TimeUnit.SECONDS);
        startLatch.countDown(); // Release all threads concurrently
        executor.shutdown();
        boolean finished = executor.awaitTermination(15, TimeUnit.SECONDS);
        assertThat(finished).isTrue();

        // Exactly ONE thread should have successfully applied the penalty
        assertThat(successCount.get()).isEqualTo(1);
        // All other 7 threads should have detected the duplicate and returned false
        assertThat(duplicateCount.get()).isEqualTo(threadCount - 1);

        // Verification in database:
        User updatedUser = userRepository.findByIdNotDeleted(testUserId).orElseThrow();
        // Initial score 100 - 10 = exactly 90 (NOT 20 or 0 from race conditions)
        assertThat(updatedUser.getReputationScore()).isEqualTo(90);

        // Exactly ONE reputation_history record must exist for this auction
        List<ReputationHistory> histories = historyRepository.findByUserId(testUserId);
        assertThat(histories).hasSize(1);
        assertThat(histories.get(0).getDeltaScore()).isEqualTo(-10);
        assertThat(histories.get(0).getPreviousScore()).isEqualTo(100);
        assertThat(histories.get(0).getNewScore()).isEqualTo(90);
        assertThat(histories.get(0).getReason()).contains(auctionId);
    }

    @Test
    @DisplayName("BE2-05: Sequential duplicate calls for the same auction are idempotent (2nd call returns false)")
    void sequentialDuplicatePenalty_isIdempotent() {
        String auctionId = "AUC-SEQ-" + UUID.randomUUID();

        boolean firstCall = reputationService.applyAuctionTimeoutPenalty(
                testUserId, 10, auctionId, "First attempt"
        );
        assertThat(firstCall).isTrue();

        boolean secondCall = reputationService.applyAuctionTimeoutPenalty(
                testUserId, 10, auctionId, "Duplicate retry attempt"
        );
        assertThat(secondCall).isFalse();

        User user = userRepository.findByIdNotDeleted(testUserId).orElseThrow();
        assertThat(user.getReputationScore()).isEqualTo(90);

        List<ReputationHistory> histories = historyRepository.findByUserId(testUserId);
        assertThat(histories).hasSize(1);
    }

    @Test
    @DisplayName("BE2-05: Distinct auctions for same user apply cumulative penalties correctly")
    void distinctAuctions_applyCumulativePenalties() {
        String auction1 = "AUC-DIST-1-" + UUID.randomUUID();
        String auction2 = "AUC-DIST-2-" + UUID.randomUUID();

        boolean call1 = reputationService.applyAuctionTimeoutPenalty(testUserId, 10, auction1, "Timeout 1");
        boolean call2 = reputationService.applyAuctionTimeoutPenalty(testUserId, 10, auction2, "Timeout 2");

        assertThat(call1).isTrue();
        assertThat(call2).isTrue();

        User user = userRepository.findByIdNotDeleted(testUserId).orElseThrow();
        assertThat(user.getReputationScore()).isEqualTo(80);

        List<ReputationHistory> histories = historyRepository.findByUserId(testUserId);
        assertThat(histories).hasSize(2);
    }

    @Test
    @DisplayName("BE2-05: Clamping guard prevents reputation score from dropping below 0")
    void reputationScore_clampedAtZero() {
        String auctionId = "AUC-CLAMP-" + UUID.randomUUID();

        // Set user initial score to 6, apply fixed 10-point penalty -> 6 - 10 = -4, clamped at 0
        User user = userRepository.findByIdNotDeleted(testUserId).orElseThrow();
        user.setReputationScore(6);
        userRepository.save(user);

        boolean applied = reputationService.applyAuctionTimeoutPenalty(testUserId, 10, auctionId, "Severe timeout");
        assertThat(applied).isTrue();

        User updatedUser = userRepository.findByIdNotDeleted(testUserId).orElseThrow();
        assertThat(updatedUser.getReputationScore()).isEqualTo(0);
    }

    @Test
    @DisplayName("BE2-05 Substring Collision Fix: AUC-5001 and AUC-50010 do NOT collide; both apply penalty")
    void substringNonCollision_auc5001AndAuc50010_bothPenalized() {
        String baseId = "AUC-COLLISION-TEST-" + UUID.randomUUID();
        String auction1 = baseId + "-5001";
        String auction2 = baseId + "-50010"; // Suffix extension of auction1

        boolean applied1 = reputationService.applyAuctionTimeoutPenalty(testUserId, 10, auction1, "Timeout 1");
        boolean applied2 = reputationService.applyAuctionTimeoutPenalty(testUserId, 10, auction2, "Timeout 2");

        assertThat(applied1).isTrue();
        assertThat(applied2).isTrue();

        User user = userRepository.findByIdNotDeleted(testUserId).orElseThrow();
        // 100 - 10 - 10 = 80
        assertThat(user.getReputationScore()).isEqualTo(80);

        List<ReputationHistory> histories = historyRepository.findByUserId(testUserId);
        assertThat(histories).hasSize(2);
    }

    @Test
    @DisplayName("BE2-05 SQL LIKE Wildcard Collision Fix: AUC_5001 (underscore) and AUC-5001 (hyphen) do NOT collide; both apply penalty")
    void wildcardNonCollision_aucUnderscoreAndAucHyphen_bothPenalized() {
        String baseId = "AUC_COLLISION_" + UUID.randomUUID().toString().replace("-", "");
        String auctionWithUnderscore = baseId + "_5001";
        String auctionWithHyphen = baseId + "-5001";

        boolean applied1 = reputationService.applyAuctionTimeoutPenalty(testUserId, 10, auctionWithUnderscore, "Timeout 1");
        boolean applied2 = reputationService.applyAuctionTimeoutPenalty(testUserId, 10, auctionWithHyphen, "Timeout 2");

        assertThat(applied1).isTrue();
        assertThat(applied2).isTrue();

        User user = userRepository.findByIdNotDeleted(testUserId).orElseThrow();
        // 100 - 10 - 10 = 80
        assertThat(user.getReputationScore()).isEqualTo(80);

        List<ReputationHistory> histories = historyRepository.findByUserId(testUserId);
        assertThat(histories).hasSize(2);
    }
}
