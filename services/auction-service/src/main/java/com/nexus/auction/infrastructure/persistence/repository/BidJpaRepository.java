package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.infrastructure.persistence.entity.BidEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BidJpaRepository extends JpaRepository<BidEntity, UUID> {
    Optional<BidEntity> findByAuctionIdAndIdempotencyKey(UUID auctionId, String idempotencyKey);
}
