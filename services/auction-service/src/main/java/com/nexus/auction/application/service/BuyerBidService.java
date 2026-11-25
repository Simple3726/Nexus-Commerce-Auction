package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AuctionBidsPageSnapshot;
import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.dto.UserBidItemResponse;
import com.nexus.auction.application.port.in.BuyerBidUseCase;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.common.exception.BusinessException;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BuyerBidService implements BuyerBidUseCase {

    private static final Logger log = LoggerFactory.getLogger(BuyerBidService.class);

    private final AuctionRepository auctions;
    private final BidRepository bids;
    private AuctionRoomCache roomCache;

    @Autowired(required = false)
    public void setRoomCache(AuctionRoomCache roomCache) {
        this.roomCache = roomCache;
    }

    @Autowired
    public BuyerBidService(AuctionRepository auctions, BidRepository bids) {
        this.auctions = auctions;
        this.bids = bids;
    }

    @Override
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

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        boolean isTimeDesc = sortBy != null && sortBy.equalsIgnoreCase("TIME_DESC");
        String sortKey = isTimeDesc ? "TIME_DESC" : "AMOUNT_DESC";
        boolean cacheable = safePage == 0 && safeSize <= 50;

        if (cacheable) {
            Optional<AuctionBidsPageSnapshot> cached = readBidsPageSafely(auctionId, sortKey, safePage, safeSize);
            if (cached.isPresent()) {
                AuctionBidsPageSnapshot snapshot = cached.get();
                if (!snapshot.canAccess(viewerId, isAdmin)) {
                    throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
                }
                return snapshot.toPageResponse(viewerId);
            }
        }

        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!auction.canAccess(viewerId, isAdmin)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        Sort sort = isTimeDesc
                ? Sort.by(Sort.Order.desc("placedAt"))
                : Sort.by(Sort.Order.desc("amount"), Sort.Order.asc("placedAt"));

        Page<Bid> pagedBids = bids.findByAuctionIdPaged(auctionId, PageRequest.of(safePage, safeSize, sort));
        if (cacheable) {
            writeBidsPageSafely(auctionId, sortKey, safePage, safeSize, AuctionBidsPageSnapshot.fromDomain(auction, pagedBids));
        }

        Page<BidHistoryItemResponse> mapped = pagedBids.map(b -> BidHistoryItemResponse.fromDomain(b, viewerId));
        return PageResponse.from(mapped);
    }

    private Optional<AuctionBidsPageSnapshot> readBidsPageSafely(UUID auctionId, String sortKey, int page, int size) {
        if (roomCache == null) {
            return Optional.empty();
        }
        try {
            return roomCache.getBidsPage(auctionId, sortKey, page, size);
        } catch (Exception ex) {
            log.warn("Failed reading bids page cache for auction={}, falling back to DB: {}", auctionId, ex.getMessage());
            return Optional.empty();
        }
    }

    private void writeBidsPageSafely(UUID auctionId, String sortKey, int page, int size, AuctionBidsPageSnapshot snapshot) {
        if (roomCache == null) {
            return;
        }
        try {
            roomCache.putBidsPage(auctionId, sortKey, page, size, snapshot);
        } catch (Exception ex) {
            log.warn("Failed writing bids page cache for auction={}: {}", auctionId, ex.getMessage());
        }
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

