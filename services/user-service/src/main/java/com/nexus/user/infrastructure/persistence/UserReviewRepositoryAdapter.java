package com.nexus.user.infrastructure.persistence;

import com.nexus.user.application.port.UserReviewRepository;
import com.nexus.user.domain.model.UserReview;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
@RequiredArgsConstructor
public class UserReviewRepositoryAdapter implements UserReviewRepository {

    private final UserReviewJpaRepository jpaRepository;

    @Override
    public boolean existsByTransactionAndReviewer(UUID transactionId, UUID reviewerId) {
        return jpaRepository.existsByTransactionIdAndReviewerId(transactionId, reviewerId);
    }

    @Override
    public UserReview save(UserReview review) {
        UserReviewJpaEntity entity = toEntity(review);
        UserReviewJpaEntity saved = jpaRepository.save(entity);
        return toDomain(saved);
    }

    @Override
    public long countByTargetUser(UUID targetUserId) {
        return jpaRepository.countByTargetUserId(targetUserId);
    }

    @Override
    public long countPositiveReviews(UUID targetUserId) {
        return jpaRepository.countByTargetUserIdAndScoreGreaterThanEqual(targetUserId, 4);
    }

    @Override
    public Double calculateAverageScore(UUID targetUserId) {
        return jpaRepository.calculateAverageScore(targetUserId);
    }

    @Override
    public Page<UserReview> findByTargetUser(UUID targetUserId, Pageable pageable) {
        return jpaRepository.findByTargetUserId(targetUserId, pageable).map(this::toDomain);
    }

    private UserReview toDomain(UserReviewJpaEntity entity) {
        if (entity == null) return null;
        return UserReview.builder()
                .id(entity.getId())
                .reviewerId(entity.getReviewerId())
                .targetUserId(entity.getTargetUserId())
                .transactionId(entity.getTransactionId())
                .transactionType(entity.getTransactionType())
                .score(entity.getScore())
                .comment(entity.getComment())
                .createdAt(entity.getCreatedAt())
                .build();
    }

    private UserReviewJpaEntity toEntity(UserReview domain) {
        if (domain == null) return null;
        return UserReviewJpaEntity.builder()
                .id(domain.getId())
                .reviewerId(domain.getReviewerId())
                .targetUserId(domain.getTargetUserId())
                .transactionId(domain.getTransactionId())
                .transactionType(domain.getTransactionType())
                .score(domain.getScore())
                .comment(domain.getComment())
                .createdAt(domain.getCreatedAt())
                .build();
    }
}
