package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuctionJpaRepository extends JpaRepository<AuctionEntity, UUID> {

    /**
     * BR-01 (SRS 3.5.1.1): Kiểm tra SKU đã có phiên ở trạng thái SCHEDULED hoặc ACTIVE hay chưa.
     */
    boolean existsBySkuIdAndStatusIn(UUID skuId, Collection<AuctionStatus> statuses);

    /**
     * BR-01 (SRS 3.5.1.1): Kiểm tra Product đã có phiên ở trạng thái SCHEDULED hoặc ACTIVE hay chưa.
     */
    boolean existsByProductIdAndStatusIn(UUID productId, Collection<AuctionStatus> statuses);

    /**
     * BR-02 (SRS 3.5.1): Đếm số phiên đang mở (SCHEDULED + ACTIVE) của một Seller.
     */
    long countBySellerIdAndStatusIn(UUID sellerId, Collection<AuctionStatus> statuses);

    List<AuctionEntity> findBySellerIdOrderByCreatedAtDesc(UUID sellerId);

    List<AuctionEntity> findByStatusAndStartTimeLessThanEqual(AuctionStatus status, Instant now);

    List<AuctionEntity> findByStatusAndEndTimeLessThanEqual(AuctionStatus status, Instant now);
}
