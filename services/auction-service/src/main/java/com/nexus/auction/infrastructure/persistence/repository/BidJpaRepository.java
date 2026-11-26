package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.infrastructure.persistence.entity.BidEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BidJpaRepository extends JpaRepository<BidEntity, UUID> {

    Optional<BidEntity> findByAuctionIdAndIdempotencyKey(UUID auctionId, String idempotencyKey);

    Optional<BidEntity> findByAuctionIdAndBidderIdAndIdempotencyKey(
            UUID auctionId,
            UUID bidderId,
            String idempotencyKey
    );

    List<BidEntity> findByAuctionIdOrderByAmountDescPlacedAtAsc(UUID auctionId);

    List<BidEntity> findByAuctionIdAndStatus(UUID auctionId, BidStatus status);

    @Modifying
    @Query("UPDATE BidEntity b SET b.status = :newStatus WHERE b.auctionId = :auctionId AND b.status = :currentStatus")
    int updateStatusByAuctionId(
            @Param("auctionId") UUID auctionId,
            @Param("currentStatus") BidStatus currentStatus,
            @Param("newStatus") BidStatus newStatus
    );

    Page<BidEntity> findByAuctionId(UUID auctionId, Pageable pageable);

    boolean existsByAuctionIdAndBidderId(UUID auctionId, UUID bidderId);

    @Query("SELECT COUNT(DISTINCT b.bidderId) FROM BidEntity b WHERE b.auctionId = :auctionId")
    long countDistinctBiddersByAuctionId(@Param("auctionId") UUID auctionId);

    @Query("SELECT COUNT(DISTINCT b.auctionId) FROM BidEntity b WHERE b.bidderId = :bidderId")
    long countDistinctAuctionsByBidderId(@Param("bidderId") UUID bidderId);

    @Query(value = """
        SELECT b FROM BidEntity b
        WHERE b.bidderId = :bidderId
          AND (CAST(:status AS string) IS NULL OR b.status = :status)
        ORDER BY b.placedAt DESC
    """,
    countQuery = """
        SELECT count(b) FROM BidEntity b
        WHERE b.bidderId = :bidderId
          AND (CAST(:status AS string) IS NULL OR b.status = :status)
    """)
    Page<BidEntity> findByBidderWithFilters(
            @Param("bidderId") UUID bidderId,
            @Param("status") BidStatus status,
            Pageable pageable
    );
}
