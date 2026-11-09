package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.infrastructure.persistence.entity.AuctionAllowedBidderEntity;
import com.nexus.auction.infrastructure.persistence.entity.AuctionAllowedBidderId;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuctionAllowedBidderJpaRepository
        extends JpaRepository<AuctionAllowedBidderEntity, AuctionAllowedBidderId> {

    List<AuctionAllowedBidderEntity> findByAuctionId(UUID auctionId);

    boolean existsByAuctionIdAndUserId(UUID auctionId, UUID userId);

    @Modifying
    @Query("DELETE FROM AuctionAllowedBidderEntity a WHERE a.auctionId = :auctionId")
    void deleteByAuctionId(@Param("auctionId") UUID auctionId);
}
