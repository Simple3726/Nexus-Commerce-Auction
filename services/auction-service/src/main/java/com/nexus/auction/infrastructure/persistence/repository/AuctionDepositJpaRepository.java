package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.domain.model.AuctionDepositStatus;
import com.nexus.auction.infrastructure.persistence.entity.AuctionDepositEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface AuctionDepositJpaRepository extends JpaRepository<AuctionDepositEntity, UUID> {

    Optional<AuctionDepositEntity> findByAuctionIdAndBidderId(UUID auctionId, UUID bidderId);

    List<AuctionDepositEntity> findByAuctionId(UUID auctionId);

    List<AuctionDepositEntity> findByAuctionIdAndStatus(UUID auctionId, AuctionDepositStatus status);

    List<AuctionDepositEntity> findByBidderIdAndStatus(UUID bidderId, AuctionDepositStatus status);

    boolean existsByAuctionIdAndBidderIdAndStatus(UUID auctionId, UUID bidderId, AuctionDepositStatus status);
}
