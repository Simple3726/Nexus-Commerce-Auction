package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AuctionInquiryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.AuctionInquiryUseCase;
import com.nexus.auction.application.port.out.AuctionInquiryRepository;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionInquiry;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.InquiryStatus;
import com.nexus.common.exception.BusinessException;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuctionInquiryService implements AuctionInquiryUseCase {

    private final AuctionInquiryRepository inquiries;
    private final AuctionRepository auctions;
    private final Clock clock;

    @Autowired
    public AuctionInquiryService(AuctionInquiryRepository inquiries, AuctionRepository auctions, Clock clock) {
        this.inquiries = inquiries;
        this.auctions = auctions;
        this.clock = clock;
    }

    @Override
    @Transactional
    public AuctionInquiryResponse createInquiry(UUID auctionId, UUID senderId, String message) {
        if (auctionId == null) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }
        if (senderId == null) {
            throw new IllegalArgumentException("senderId is required");
        }

        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!auction.canAccess(senderId, false)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        if (auction.getSellerId().equals(senderId)) {
            throw new BusinessException(AuctionErrorCode.SELLER_CANNOT_INQUIRE);
        }

        Instant now = clock.instant();
        AuctionStatus status = auction.getStatus();
        if ((status != AuctionStatus.SCHEDULED && status != AuctionStatus.ACTIVE)
                || (auction.getEndTime() != null && now.isAfter(auction.getEndTime()))) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_ACCEPTING_INQUIRIES);
        }

        AuctionInquiry inquiry = AuctionInquiry.create(UUID.randomUUID(), auctionId, senderId, message, now);
        AuctionInquiry saved = inquiries.save(inquiry);
        return AuctionInquiryResponse.fromDomain(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AuctionInquiryResponse> listInquiries(
            UUID auctionId,
            UUID viewerId,
            boolean isAdmin,
            InquiryStatus status,
            Pageable pageable
    ) {
        if (auctionId == null) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!auction.canAccess(viewerId, isAdmin)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        if (auction.getStatus() == AuctionStatus.DRAFT && !isAdmin && !auction.getSellerId().equals(viewerId)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        int page = pageable != null ? Math.max(0, pageable.getPageNumber()) : 0;
        int size = pageable != null ? Math.min(50, Math.max(1, pageable.getPageSize())) : 20;
        Pageable sortedPageable = PageRequest.of(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));

        Page<AuctionInquiry> results = inquiries.findByAuctionId(auctionId, status, sortedPageable);
        Page<AuctionInquiryResponse> mapped = results.map(AuctionInquiryResponse::fromDomain);
        return PageResponse.from(mapped);
    }

    @Override
    @Transactional
    public AuctionInquiryResponse answerInquiry(UUID auctionId, UUID inquiryId, UUID sellerId, String answer) {
        if (auctionId == null || inquiryId == null) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }
        if (sellerId == null) {
            throw new IllegalArgumentException("sellerId is required");
        }

        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!auction.getSellerId().equals(sellerId)) {
            throw new BusinessException(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP);
        }

        AuctionInquiry inquiry = inquiries.findByIdAndAuctionIdForUpdate(inquiryId, auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.INQUIRY_NOT_FOUND));

        Instant now = clock.instant();
        inquiry.answer(sellerId, answer, now);
        AuctionInquiry saved = inquiries.save(inquiry);
        return AuctionInquiryResponse.fromDomain(saved);
    }
}
