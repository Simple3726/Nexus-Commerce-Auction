package com.nexus.user.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface ReputationHistoryJpaRepository extends JpaRepository<ReputationHistoryJpaEntity, UUID> {

    List<ReputationHistoryJpaEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);

    @Query("""
           SELECT COUNT(r) > 0 FROM ReputationHistoryJpaEntity r
           WHERE r.userId = :userId
             AND (
               r.reason LIKE CONCAT('%[AUCTION_TIMEOUT:', :escapedAuctionId, ']%') ESCAPE '\\'
               OR r.reason LIKE CONCAT('%Quá hạn thanh toán phiên đấu giá #', :escapedAuctionId) ESCAPE '\\'
               OR r.reason LIKE CONCAT('%Quá hạn thanh toán phiên đấu giá #', :escapedAuctionId, ' %') ESCAPE '\\'
             )
           """)
    boolean existsTimeoutPenaltyForAuction(@Param("userId") UUID userId, @Param("escapedAuctionId") String escapedAuctionId);

    @Query("SELECT COUNT(r) > 0 FROM ReputationHistoryJpaEntity r WHERE r.userId = :userId AND r.reason LIKE %:pattern%")
    boolean existsByUserIdAndReasonContaining(@Param("userId") UUID userId, @Param("pattern") String pattern);
}
