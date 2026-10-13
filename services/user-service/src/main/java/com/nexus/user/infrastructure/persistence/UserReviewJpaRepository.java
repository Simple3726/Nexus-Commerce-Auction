package com.nexus.user.infrastructure.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface UserReviewJpaRepository extends JpaRepository<UserReviewJpaEntity, UUID> {

    boolean existsByTransactionIdAndReviewerId(UUID transactionId, UUID reviewerId);

    long countByTargetUserId(UUID targetUserId);

    long countByTargetUserIdAndScoreGreaterThanEqual(UUID targetUserId, int minScore);

    @Query("SELECT AVG(r.score) FROM UserReviewJpaEntity r WHERE r.targetUserId = :targetUserId")
    Double calculateAverageScore(@Param("targetUserId") UUID targetUserId);

    Page<UserReviewJpaEntity> findByTargetUserId(UUID targetUserId, Pageable pageable);
}
