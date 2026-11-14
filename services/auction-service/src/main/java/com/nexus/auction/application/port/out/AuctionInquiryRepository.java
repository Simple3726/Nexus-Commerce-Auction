package com.nexus.auction.application.port.out;

import com.nexus.auction.domain.model.AuctionInquiry;
import com.nexus.auction.domain.model.InquiryStatus;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface AuctionInquiryRepository {

    AuctionInquiry save(AuctionInquiry inquiry);

    Optional<AuctionInquiry> findByIdAndAuctionId(UUID id, UUID auctionId);

    Optional<AuctionInquiry> findByIdAndAuctionIdForUpdate(UUID id, UUID auctionId);

    Page<AuctionInquiry> findByAuctionId(UUID auctionId, InquiryStatus status, Pageable pageable);

    long countByAuctionId(UUID auctionId);
}
