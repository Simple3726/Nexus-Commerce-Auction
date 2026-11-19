package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.domain.model.InquiryStatus;
import com.nexus.auction.infrastructure.persistence.entity.AuctionInquiryEntity;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuctionInquiryJpaRepository extends JpaRepository<AuctionInquiryEntity, UUID> {

    Page<AuctionInquiryEntity> findByAuctionId(UUID auctionId, Pageable pageable);

    Page<AuctionInquiryEntity> findByAuctionIdAndStatus(UUID auctionId, InquiryStatus status, Pageable pageable);

    Optional<AuctionInquiryEntity> findByIdAndAuctionId(UUID id, UUID auctionId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM AuctionInquiryEntity i WHERE i.id = :id AND i.auctionId = :auctionId")
    Optional<AuctionInquiryEntity> findByIdAndAuctionIdForUpdate(
            @Param("id") UUID id,
            @Param("auctionId") UUID auctionId
    );

    long countByAuctionId(UUID auctionId);
}
