package com.nexus.user.infrastructure.persistence;

import com.nexus.user.application.port.ReputationHistoryRepository;
import com.nexus.user.domain.model.ReputationHistory;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Repository
@RequiredArgsConstructor
public class ReputationHistoryRepositoryAdapter implements ReputationHistoryRepository {

    private final ReputationHistoryJpaRepository jpaRepository;

    @Override
    public ReputationHistory save(ReputationHistory history) {
        ReputationHistoryJpaEntity entity = toEntity(history);
        ReputationHistoryJpaEntity saved = jpaRepository.save(entity);
        return toDomain(saved);
    }

    @Override
    public List<ReputationHistory> findByUserId(UUID userId) {
        return jpaRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(this::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public boolean existsByUserIdAndReasonContaining(UUID userId, String matchPattern) {
        return jpaRepository.existsByUserIdAndReasonContaining(userId, matchPattern);
    }

    @Override
    public boolean existsTimeoutPenaltyForAuction(UUID userId, String auctionId) {
        if (auctionId == null || auctionId.isBlank()) {
            return false;
        }
        // Escape LIKE wildcards to prevent collision (e.g. '_' matching any single char, '%' matching any sequence)
        String escapedAuctionId = auctionId
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        return jpaRepository.existsTimeoutPenaltyForAuction(userId, escapedAuctionId);
    }

    private ReputationHistory toDomain(ReputationHistoryJpaEntity entity) {
        if (entity == null) return null;
        return ReputationHistory.builder()
                .id(entity.getId())
                .userId(entity.getUserId())
                .adjustedBy(entity.getAdjustedBy())
                .deltaScore(entity.getDeltaScore())
                .previousScore(entity.getPreviousScore())
                .newScore(entity.getNewScore())
                .reason(entity.getReason())
                .createdAt(entity.getCreatedAt())
                .build();
    }

    private ReputationHistoryJpaEntity toEntity(ReputationHistory domain) {
        if (domain == null) return null;
        return ReputationHistoryJpaEntity.builder()
                .id(domain.getId())
                .userId(domain.getUserId())
                .adjustedBy(domain.getAdjustedBy())
                .deltaScore(domain.getDeltaScore())
                .previousScore(domain.getPreviousScore())
                .newScore(domain.getNewScore())
                .reason(domain.getReason())
                .createdAt(domain.getCreatedAt())
                .build();
    }
}
