package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.infrastructure.persistence.entity.BidEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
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
}
