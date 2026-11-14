package com.nexus.auction.application.port.in;

import com.nexus.auction.application.dto.AuctionInquiryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.domain.model.InquiryStatus;
import java.util.UUID;
import org.springframework.data.domain.Pageable;

public interface AuctionInquiryUseCase {

    AuctionInquiryResponse createInquiry(UUID auctionId, UUID senderId, String message);

    PageResponse<AuctionInquiryResponse> listInquiries(
            UUID auctionId,
            UUID viewerId,
            boolean isAdmin,
            InquiryStatus status,
            Pageable pageable
    );

    AuctionInquiryResponse answerInquiry(UUID auctionId, UUID inquiryId, UUID sellerId, String answer);
}
