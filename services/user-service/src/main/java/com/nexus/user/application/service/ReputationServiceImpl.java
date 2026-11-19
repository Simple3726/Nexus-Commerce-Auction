package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.ReputationHistoryRepository;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.port.UserReviewRepository;
import com.nexus.user.domain.model.ReputationHistory;
import com.nexus.user.domain.model.TrustLevel;
import com.nexus.user.domain.model.User;
import com.nexus.user.domain.model.UserReview;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ReputationServiceImpl implements ReputationService {

    private final UserRepository userRepository;
    private final UserReviewRepository reviewRepository;
    private final ReputationHistoryRepository historyRepository;
    private final DomainEventPublisher eventPublisher;

    @Autowired(required = false)
    private AdminAuditLogService auditLogService;

    @Override
    @Transactional(readOnly = true)
    public UserReputationSummaryResponse getReputationSummary(UUID userId) {
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        long totalReviews = reviewRepository.countByTargetUser(userId);
        TrustLevel trustLevel = TrustLevel.fromScore(user.getReputationScore());

        return new UserReputationSummaryResponse(
                user.getId(),
                user.getReputationScore(),
                trustLevel.name(),
                totalReviews
        );
    }

    @Override
    @Transactional
    public void ratePartner(UUID reviewerId, RateUserRequest request) {
        // 1. Ràng buộc: Cấm tự đánh giá chính mình (SRS 3.1.2.1, UC-US-16 BR-1)
        if (reviewerId.equals(request.targetUserId())) {
            throw new BusinessException(UserErrorCode.USR_CANNOT_RATE_SELF);
        }

        // 2. Ràng buộc: Thang điểm phải từ 1 đến 5 sao
        if (request.score() < 1 || request.score() > 5) {
            throw new BusinessException(UserErrorCode.USR_INVALID_RATING_SCORE);
        }

        // 3. Ràng buộc: Mỗi giao dịch chỉ được đánh giá 1 lần cho mỗi bên (UC-US-16 BR-1 / 3-AF)
        if (reviewRepository.existsByTransactionAndReviewer(request.transactionId(), reviewerId)) {
            throw new BusinessException(UserErrorCode.USR_TRANSACTION_ALREADY_RATED);
        }

        User targetUser = userRepository.findByIdNotDeleted(request.targetUserId())
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        // 4. Lưu bản ghi đánh giá
        UserReview review = UserReview.builder()
                .reviewerId(reviewerId)
                .targetUserId(targetUser.getId())
                .transactionId(request.transactionId())
                .transactionType("DIRECT_ORDER")
                .score(request.score())
                .comment(request.comment())
                .build();
        reviewRepository.save(review);

        // 5. Cập nhật điểm uy tín theo kết quả đánh giá (UC-US-17)
        int oldScore = targetUser.getReputationScore();
        TrustLevel oldLevel = TrustLevel.fromScore(oldScore);

        int delta = 0;
        if (request.score() == 5) delta = 1;
        else if (request.score() == 4) delta = 0;
        else if (request.score() == 3) delta = -1;
        else delta = -2;

        int newScore = Math.max(0, Math.min(100, oldScore + delta));
        targetUser.setReputationScore(newScore);
        targetUser.setTotalTx(targetUser.getTotalTx() + 1);
        userRepository.save(targetUser);

        TrustLevel newLevel = TrustLevel.fromScore(newScore);

        // 6. Phát sinh Domain Events (SRS 2.8, UC-US-16, UC-US-17)
        eventPublisher.publish("USER", targetUser.getId().toString(), "user.rated.v1",
                Map.of("targetUserId", targetUser.getId(), "reviewerId", reviewerId, "score", request.score()));

        if (newScore != oldScore) {
            eventPublisher.publish("USER", targetUser.getId().toString(), "user.reputation.updated.v1",
                    Map.of("userId", targetUser.getId(), "newScore", newScore));
        }

        if (oldLevel != newLevel) {
            eventPublisher.publish("USER", targetUser.getId().toString(), "user.trust_level.changed.v1",
                    Map.of("userId", targetUser.getId(), "oldLevel", oldLevel.name(), "newLevel", newLevel.name()));
        }
    }

    @Override
    @Transactional
    public void adjustReputation(UUID adminId, UUID targetUserId, AdjustReputationRequest request) {
        // Safeguard: Chống Admin tự điều chỉnh điểm uy tín của mình (UC-US-22 1-AF)
        if (adminId.equals(targetUserId)) {
            throw new BusinessException(UserErrorCode.USR_CANNOT_ADJUST_OWN_REPUTATION);
        }

        User user = userRepository.findByIdNotDeleted(targetUserId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        int oldScore = user.getReputationScore();
        TrustLevel oldLevel = TrustLevel.fromScore(oldScore);

        // Clamping điểm trong khoảng [0, 100] (SRS 3.1.2.2, Q11, Q17)
        int newScore = Math.max(0, Math.min(100, oldScore + request.deltaScore()));
        user.setReputationScore(newScore);
        userRepository.save(user);

        // Ghi lịch sử kiểm toán bất biến (Audit Log - SRS 3.1.2.8, UC-US-22)
        ReputationHistory history = ReputationHistory.builder()
                .userId(targetUserId)
                .adjustedBy(adminId)
                .deltaScore(request.deltaScore())
                .previousScore(oldScore)
                .newScore(newScore)
                .reason(request.reason().trim())
                .build();
        historyRepository.save(history);

        TrustLevel newLevel = TrustLevel.fromScore(newScore);

        // Phát tán Outbox events
        eventPublisher.publish("USER", user.getId().toString(), "user.reputation.updated.v1",
                Map.of("userId", user.getId(), "delta", request.deltaScore(), "newScore", newScore, "reason", request.reason()));

        if (request.deltaScore() < 0) {
            eventPublisher.publish("USER", user.getId().toString(), "user.reputation.penalty.applied.v1",
                    Map.of(
                            "userId", user.getId(),
                            "penaltyPoints", Math.abs(request.deltaScore()),
                            "penalty", request.deltaScore(),
                            "reason", request.reason() != null ? request.reason().trim() : ""
                    ));
        }

        if (oldLevel != newLevel) {
            eventPublisher.publish("USER", user.getId().toString(), "user.trust_level.changed.v1",
                    Map.of("userId", user.getId(), "oldLevel", oldLevel.name(), "newLevel", newLevel.name()));
        }
    }

    private static final UUID SYSTEM_ADMIN_ID = UUID.fromString("0c11b6db-53ea-4646-9034-5d327b77553c");
    private static final int BR14_TIMEOUT_PENALTY_POINTS = 10;

    @Override
    @Transactional
    public boolean applyAuctionTimeoutPenalty(UUID userId, int penaltyPoints, String auctionId, String reason) {
        User user = userRepository.findByIdNotDeletedWithLock(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        String sanitizedAuctionId = (auctionId != null && !auctionId.isBlank()) ? auctionId.trim() : "UNKNOWN";
        String deduplicationKey = "[AUCTION_TIMEOUT:" + sanitizedAuctionId + "]";

        if (!"UNKNOWN".equalsIgnoreCase(sanitizedAuctionId)) {
            boolean alreadyPenalized = historyRepository.existsTimeoutPenaltyForAuction(userId, sanitizedAuctionId);

            if (alreadyPenalized) {
                log.info("Auction payment timeout penalty already applied for userId={}, auctionId={}. Skipping duplicate penalty.",
                        userId, sanitizedAuctionId);
                return false;
            }
        }

        if (penaltyPoints != 0 && penaltyPoints != BR14_TIMEOUT_PENALTY_POINTS) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "BR-14 requires exact 10 penalty points");
        }
        int effectivePenalty = -BR14_TIMEOUT_PENALTY_POINTS;
        int oldScore = user.getReputationScore();
        TrustLevel oldLevel = TrustLevel.fromScore(oldScore);
        int newScore = Math.max(0, Math.min(100, oldScore + effectivePenalty));

        user.setReputationScore(newScore);
        userRepository.save(user);

        String resolvedReason;
        if (reason != null && !reason.isBlank()) {
            resolvedReason = reason.contains(deduplicationKey)
                    ? reason.trim()
                    : (deduplicationKey + " " + reason.trim());
        } else {
            resolvedReason = deduplicationKey + " Quá hạn thanh toán phiên đấu giá #" + sanitizedAuctionId;
        }

        UUID adjustedBy = resolveSystemActor();

        ReputationHistory history = ReputationHistory.builder()
                .userId(userId)
                .adjustedBy(adjustedBy)
                .deltaScore(effectivePenalty)
                .previousScore(oldScore)
                .newScore(newScore)
                .reason(resolvedReason)
                .build();
        historyRepository.save(history);

        if (auditLogService != null) {
            try {
                auditLogService.recordUserCompliance(
                        userId,
                        "Auction Payment Timeout Penalty (" + effectivePenalty + " pts): " + resolvedReason,
                        "SANCTION / PENALTY",
                        "Score: " + oldScore + " -> " + newScore,
                        "SYS-AUCTION-SETTLEMENT",
                        "gavel",
                        true,
                        sanitizedAuctionId
                );
            } catch (Exception ignored) {}
        }

        TrustLevel newLevel = TrustLevel.fromScore(newScore);

        eventPublisher.publish("USER", user.getId().toString(), "user.reputation.updated.v1",
                Map.of("userId", user.getId(), "delta", effectivePenalty, "newScore", newScore, "reason", resolvedReason));

        eventPublisher.publish("USER", user.getId().toString(), "user.reputation.penalty.applied.v1",
                Map.of(
                        "userId", user.getId(),
                        "auctionId", sanitizedAuctionId,
                        "penaltyPoints", Math.abs(effectivePenalty),
                        "penalty", effectivePenalty,
                        "newScore", newScore,
                        "reason", resolvedReason
                ));

        if (oldLevel != newLevel) {
            eventPublisher.publish("USER", user.getId().toString(), "user.trust_level.changed.v1",
                    Map.of("userId", user.getId(), "oldLevel", oldLevel.name(), "newLevel", newLevel.name()));
        }

        return true;
    }

    private UUID resolveSystemActor() {
        return userRepository.findById(SYSTEM_ADMIN_ID)
                .map(User::getId)
                .orElseThrow(() -> new BusinessException(
                        UserErrorCode.USR_INTERNAL_ERROR,
                        "System administrator account (0c11b6db-53ea-4646-9034-5d327b77553c) not found for audit logging"
                ));
    }

    @Override
    @Transactional(readOnly = true)
    public StoreReviewsResponse getSellerReviews(UUID sellerId, int page, int limit) {
        int pageIndex = Math.max(0, page - 1);
        int pageSize = Math.max(1, limit);
        Pageable pageable = PageRequest.of(pageIndex, pageSize, Sort.by(Sort.Direction.DESC, "createdAt"));

        Page<UserReview> reviewPage = reviewRepository.findByTargetUser(sellerId, pageable);

        Double avgScore = reviewRepository.calculateAverageScore(sellerId);
        double roundedAvg = avgScore != null
                ? BigDecimal.valueOf(avgScore).setScale(1, RoundingMode.HALF_UP).doubleValue()
                : 5.0;

        long totalReviews = reviewRepository.countByTargetUser(sellerId);
        long positiveCount = reviewRepository.countPositiveReviews(sellerId);
        double positiveRate = totalReviews > 0
                ? BigDecimal.valueOf((positiveCount * 100.0) / totalReviews).setScale(1, RoundingMode.HALF_UP).doubleValue()
                : 100.0;

        List<StoreReviewsResponse.ReviewItem> items = reviewPage.getContent().stream()
                .map(r -> new StoreReviewsResponse.ReviewItem(
                        r.getId(),
                        r.getScore(),
                        r.getTransactionType(),
                        r.getComment()
                ))
                .collect(Collectors.toList());

        StoreReviewsResponse.ReputationSummary summary = new StoreReviewsResponse.ReputationSummary(
                new StoreReviewsResponse.OverallRating(roundedAvg, totalReviews, positiveRate)
        );

        StoreReviewsResponse.StorePagination pagination = new StoreReviewsResponse.StorePagination(
                page,
                limit,
                reviewPage.getTotalElements()
        );

        return new StoreReviewsResponse(summary, items, pagination);
    }
}
