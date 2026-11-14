package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.ReputationHistoryRepository;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.port.UserReviewRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.UserReview;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ReputationServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserReviewRepository reviewRepository;

    @Mock
    private ReputationHistoryRepository historyRepository;

    @Mock
    private DomainEventPublisher eventPublisher;

    @InjectMocks
    private ReputationServiceImpl reputationService;

    private UUID buyerId;
    private UUID sellerId;
    private UUID transactionId;
    private User seller;

    @BeforeEach
    void setUp() {
        buyerId = UUID.randomUUID();
        sellerId = UUID.randomUUID();
        transactionId = UUID.randomUUID();

        seller = User.builder()
                .id(sellerId)
                .fullName("Seller Shop")
                .email("seller@shop.vn")
                .role("SELLER")
                .reputationScore(98)
                .totalTx(50)
                .build();
    }

    @Test
    @DisplayName("UC-US-21: View user reputation overview successfully")
    void getReputationSummary_success() {
        when(userRepository.findByIdNotDeleted(sellerId)).thenReturn(Optional.of(seller));
        when(reviewRepository.countByTargetUser(sellerId)).thenReturn(120L);

        UserReputationSummaryResponse res = reputationService.getReputationSummary(sellerId);

        assertNotNull(res);
        assertEquals(sellerId, res.userId());
        assertEquals(98, res.trustScore());
        assertEquals("LEVEL_5", res.trustLevel());
        assertEquals(120L, res.totalReviews());
    }

    @Test
    @DisplayName("UC-US-16 / BR-1: Self-rating is prohibited")
    void ratePartner_selfRating_throwsException() {
        RateUserRequest req = new RateUserRequest(transactionId, buyerId, 5, "Self rate");

        BusinessException ex = assertThrows(BusinessException.class, () -> reputationService.ratePartner(buyerId, req));
        assertEquals(UserErrorCode.USR_CANNOT_RATE_SELF, ex.getErrorCode());
        verify(reviewRepository, never()).save(any());
    }

    @Test
    @DisplayName("UC-US-16: Invalid rating score (outside 1-5 stars) throws USR_INVALID_RATING_SCORE")
    void ratePartner_invalidScore_throwsException() {
        RateUserRequest req = new RateUserRequest(transactionId, sellerId, 6, "Invalid");

        BusinessException ex = assertThrows(BusinessException.class, () -> reputationService.ratePartner(buyerId, req));
        assertEquals(UserErrorCode.USR_INVALID_RATING_SCORE, ex.getErrorCode());
    }

    @Test
    @DisplayName("UC-US-16 / BR-1: Duplicate transaction rating throws USR_TRANSACTION_ALREADY_RATED")
    void ratePartner_duplicateRating_throwsException() {
        when(reviewRepository.existsByTransactionAndReviewer(transactionId, buyerId)).thenReturn(true);

        RateUserRequest req = new RateUserRequest(transactionId, sellerId, 5, "Repeat");

        BusinessException ex = assertThrows(BusinessException.class, () -> reputationService.ratePartner(buyerId, req));
        assertEquals(UserErrorCode.USR_TRANSACTION_ALREADY_RATED, ex.getErrorCode());
    }

    @Test
    @DisplayName("UC-US-16 & 17: Rating partner succeeds, increases reputation and publishes Outbox events")
    void ratePartner_success() {
        when(reviewRepository.existsByTransactionAndReviewer(transactionId, buyerId)).thenReturn(false);
        when(userRepository.findByIdNotDeleted(sellerId)).thenReturn(Optional.of(seller));

        RateUserRequest req = new RateUserRequest(transactionId, sellerId, 5, "Super fast delivery");
        reputationService.ratePartner(buyerId, req);

        verify(reviewRepository).save(any(UserReview.class));
        verify(userRepository).save(seller);
        assertEquals(99, seller.getReputationScore()); // 98 + 1 = 99
        verify(eventPublisher).publish(eq("USER"), eq(sellerId.toString()), eq("user.rated.v1"), any());
        verify(eventPublisher).publish(eq("USER"), eq(sellerId.toString()), eq("user.reputation.updated.v1"), any());
    }

    @Test
    @DisplayName("UC-US-22 / 1-AF: Admin cannot adjust their own reputation")
    void adjustReputation_selfAdjustment_throwsException() {
        UUID adminId = UUID.randomUUID();
        AdjustReputationRequest req = new AdjustReputationRequest(-10, "Violated policy");

        BusinessException ex = assertThrows(BusinessException.class, () -> reputationService.adjustReputation(adminId, adminId, req));
        assertEquals(UserErrorCode.USR_CANNOT_ADJUST_OWN_REPUTATION, ex.getErrorCode());
        verify(historyRepository, never()).save(any());
    }

    @Test
    @DisplayName("UC-US-22: Admin adjusts reputation successfully with audit log and bounds clamping [0, 100]")
    void adjustReputation_success_withClamping() {
        UUID adminId = UUID.randomUUID();
        when(userRepository.findByIdNotDeleted(sellerId)).thenReturn(Optional.of(seller));

        // Giảm 150 điểm, điểm ban đầu 98 -> clamped về 0
        AdjustReputationRequest req = new AdjustReputationRequest(-150, "Severe violation of auction policies");
        reputationService.adjustReputation(adminId, sellerId, req);

        assertEquals(0, seller.getReputationScore());
        verify(historyRepository).save(any());
        verify(eventPublisher).publish(eq("USER"), eq(sellerId.toString()), eq("user.reputation.penalty.applied.v1"), any());
        verify(eventPublisher).publish(eq("USER"), eq(sellerId.toString()), eq("user.trust_level.changed.v1"), any());
    }

    @Test
    @DisplayName("UC-US-18 & 21: Get store reviews and reputation (Seller) with pagination")
    void getSellerReviews_success() {
        UserReview review = UserReview.builder()
                .id(UUID.randomUUID())
                .score(5)
                .transactionType("DIRECT_ORDER")
                .comment("High quality item")
                .build();

        Page<UserReview> page = new PageImpl<>(List.of(review), PageRequest.of(0, 10), 10L);
        when(reviewRepository.findByTargetUser(eq(sellerId), any(Pageable.class))).thenReturn(page);
        when(reviewRepository.calculateAverageScore(sellerId)).thenReturn(4.8);
        when(reviewRepository.countByTargetUser(sellerId)).thenReturn(10L);
        when(reviewRepository.countPositiveReviews(sellerId)).thenReturn(9L);

        StoreReviewsResponse res = reputationService.getSellerReviews(sellerId, 1, 10);

        assertNotNull(res);
        assertEquals(4.8, res.reputationSummary().overallRating().score());
        assertEquals(10L, res.reputationSummary().overallRating().totalReviews());
        assertEquals(90.0, res.reputationSummary().overallRating().positiveRatePercentage());
        assertEquals(1, res.items().size());
        assertEquals(10L, res.pagination().totalItems());
    }

    @Test
    @DisplayName("BE1-05 & BR-14: Apply auction payment timeout penalty deducts exactly 10 points and records system admin actor")
    void applyAuctionTimeoutPenalty_success() {
        when(userRepository.findByIdNotDeletedWithLock(sellerId)).thenReturn(Optional.of(seller));
        when(historyRepository.existsTimeoutPenaltyForAuction(sellerId, "AUC-8801")).thenReturn(false);
        User systemAdmin = User.builder().id(UUID.fromString("0c11b6db-53ea-4646-9034-5d327b77553c")).role("ADMIN").build();
        when(userRepository.findById(eq(UUID.fromString("0c11b6db-53ea-4646-9034-5d327b77553c")))).thenReturn(Optional.of(systemAdmin));

        boolean applied = reputationService.applyAuctionTimeoutPenalty(sellerId, 10, "AUC-8801", "Overdue auction settlement");

        assertTrue(applied);
        assertEquals(88, seller.getReputationScore());
        verify(userRepository).save(seller);
        verify(historyRepository).save(any());
        verify(eventPublisher).publish(eq("USER"), eq(sellerId.toString()), eq("user.reputation.penalty.applied.v1"), any());
    }

    @Test
    @DisplayName("BR-14: Reject caller attempting to deduct arbitrary amount (e.g. 250 points)")
    void applyAuctionTimeoutPenalty_invalidPoints_throwsValidationException() {
        when(userRepository.findByIdNotDeletedWithLock(sellerId)).thenReturn(Optional.of(seller));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> reputationService.applyAuctionTimeoutPenalty(sellerId, 250, "AUC-8801", "Illegal amount"));
        assertEquals(UserErrorCode.USR_VALIDATION_FAILED, ex.getErrorCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("BE2-05: Duplicate auction timeout penalty is skipped idempotently without deducting points")
    void applyAuctionTimeoutPenalty_whenAlreadyPenalized_skipsAndReturnsFalse() {
        when(userRepository.findByIdNotDeletedWithLock(sellerId)).thenReturn(Optional.of(seller));
        when(historyRepository.existsTimeoutPenaltyForAuction(sellerId, "AUC-8801")).thenReturn(true);

        boolean applied = reputationService.applyAuctionTimeoutPenalty(sellerId, 10, "AUC-8801", "Overdue auction settlement");

        assertFalse(applied);
        assertEquals(98, seller.getReputationScore()); // Score remains unchanged
        verify(userRepository, never()).save(any());
        verify(historyRepository, never()).save(any());
        verify(eventPublisher, never()).publish(any(), any(), eq("user.reputation.penalty.applied.v1"), any());
    }

    @Test
    @DisplayName("Audit Safety: Throws USR_INTERNAL_ERROR if no system admin account exists")
    void applyAuctionTimeoutPenalty_missingSystemAdmin_throwsInternalError() {
        when(userRepository.findByIdNotDeletedWithLock(sellerId)).thenReturn(Optional.of(seller));
        when(historyRepository.existsTimeoutPenaltyForAuction(sellerId, "AUC-8801")).thenReturn(false);
        when(userRepository.findById(eq(UUID.fromString("0c11b6db-53ea-4646-9034-5d327b77553c")))).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class,
                () -> reputationService.applyAuctionTimeoutPenalty(sellerId, 10, "AUC-8801", "Overdue settlement"));
        assertEquals(UserErrorCode.USR_INTERNAL_ERROR, ex.getErrorCode());
        verify(historyRepository, never()).save(any());
    }
}
