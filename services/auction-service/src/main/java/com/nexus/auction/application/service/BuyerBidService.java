package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.UserBidItemResponse;
import com.nexus.auction.application.port.in.BuyerBidUseCase;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.common.exception.BusinessException;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BuyerBidService implements BuyerBidUseCase {

    private final AuctionRepository auctions;
    private final BidRepository bids;

    @Autowired
    public BuyerBidService(AuctionRepository auctions, BidRepository bids) {
        this.auctions = auctions;
        this.bids = bids;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<BidHistoryItemResponse> getAuctionBidHistory(
            UUID auctionId,
            UUID viewerId,
            boolean isAdmin,
            String sortBy,
            int page,
            int size
    ) {
        if (auctionId == null) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!auction.canAccess(viewerId, isAdmin)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));

        Sort sort;
        if (sortBy != null && sortBy.equalsIgnoreCase("TIME_DESC")) {
            sort = Sort.by(Sort.Order.desc("placedAt"));
        } else {
            sort = Sort.by(Sort.Order.desc("amount"), Sort.Order.asc("placedAt"));
        }

        Page<Bid> pagedBids = bids.findByAuctionIdPaged(auctionId, PageRequest.of(safePage, safeSize, sort));
        Page<BidHistoryItemResponse> mapped = pagedBids.map(b -> BidHistoryItemResponse.fromDomain(b, viewerId));
        return PageResponse.from(mapped);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<UserBidItemResponse> getUserBids(
            UUID bidderId,
            BidStatus status,
            int page,
            int size
    ) {
        Objects.requireNonNull(bidderId, "bidderId is required");

        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));

        Page<Bid> pagedBids = bids.findByBidderIdPaged(bidderId, status, PageRequest.of(safePage, safeSize));

        Set<UUID> auctionIds = pagedBids.getContent().stream()
                .map(Bid::auctionId)
                .collect(Collectors.toSet());

        Map<UUID, Auction> auctionMap = auctions.findAllByIds(auctionIds).stream()
                .collect(Collectors.toMap(Auction::getId, Function.identity(), (a, b) -> a));

        Page<UserBidItemResponse> mapped = pagedBids.map(b -> UserBidItemResponse.fromDomain(b, auctionMap.get(b.auctionId())));
        return PageResponse.from(mapped);
    }
}

