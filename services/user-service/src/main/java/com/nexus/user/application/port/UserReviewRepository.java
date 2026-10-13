package com.nexus.user.application.port;

import com.nexus.user.domain.model.UserReview;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface UserReviewRepository {

    boolean existsByTransactionAndReviewer(UUID transactionId, UUID reviewerId);

    UserReview save(UserReview review);

    long countByTargetUser(UUID targetUserId);

    long countPositiveReviews(UUID targetUserId);

    Double calculateAverageScore(UUID targetUserId);

    Page<UserReview> findByTargetUser(UUID targetUserId, Pageable pageable);
}
