package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AuctionSettlementResponse;
import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.BuyerAuctionDetailResponse;
import com.nexus.auction.application.dto.BuyerAuctionSummaryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.BuyerAuctionUseCase;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.exception.ErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BuyerAuctionService implements BuyerAuctionUseCase {

    private static final List<AuctionStatus> DEFAULT_PUBLIC_STATUSES = List.of(
            AuctionStatus.SCHEDULED,
            AuctionStatus.ACTIVE,
            AuctionStatus.ENDED,
            AuctionStatus.SETTLED,
            AuctionStatus.COMPLETED,
            AuctionStatus.UNPAID
    );

    private static final List<AuctionStatus> ENDED_STATUSES = List.of(
            AuctionStatus.ENDED,
            AuctionStatus.SETTLED,
            AuctionStatus.COMPLETED,
            AuctionStatus.UNPAID
    );

    private final AuctionRepository auctions;
    private final BidRepository bids;
    private final Clock clock;
    private final com.nexus.auction.application.port.out.AuctionDepositRepository depositRepository;
    private final Map<UUID, Set<String>> auctionViewers = new ConcurrentHashMap<>();

    @Autowired
    public BuyerAuctionService(
            AuctionRepository auctions,
            BidRepository bids,
            Clock clock,
            @Autowired(required = false) com.nexus.auction.application.port.out.AuctionDepositRepository depositRepository
    ) {
        this.auctions = auctions;
        this.bids = bids;
        this.clock = clock;
        this.depositRepository = depositRepository;
    }

    public BuyerAuctionService(AuctionRepository auctions, BidRepository bids, Clock clock) {
        this(auctions, bids, clock, null);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<BuyerAuctionSummaryResponse> listDiscoveryAuctions(
            String statusFilter,
            String keyword,
            String sortBy,
            UUID viewerId,
            boolean isAdmin,
            int page,
            int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));

        Collection<AuctionStatus> statuses = resolveStatuses(statusFilter);
        Sort sort = resolveSort(sortBy);
        String safeKeyword = (keyword != null && !keyword.isBlank()) ? keyword.trim() : null;

        Page<Auction> auctionPage = auctions.findDiscoveryAuctions(
                statuses,
                true,
                safeKeyword,
                viewerId,
                isAdmin,
                PageRequest.of(safePage, safeSize, sort)
        );

        Instant now = clock.instant();
        Page<BuyerAuctionSummaryResponse> mapped = auctionPage.map(a -> BuyerAuctionSummaryResponse.fromDomain(a, viewerId, now));
        return PageResponse.from(mapped);
    }

    @Override
    @Transactional(readOnly = true)
    public BuyerAuctionDetailResponse getAuctionDetail(UUID auctionId, UUID viewerId, boolean isAdmin) {
        if (auctionId == null) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!auction.canAccess(viewerId, isAdmin)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        Page<Bid> recentBidsPage = bids.findByAuctionIdPaged(
                auctionId,
                PageRequest.of(0, 20, Sort.by(Sort.Order.desc("amount"), Sort.Order.asc("placedAt")))
        );

        List<BidHistoryItemResponse> recentBids = recentBidsPage.getContent().stream()
                .map(b -> BidHistoryItemResponse.fromDomain(b, viewerId))
                .toList();

        boolean isParticipating = viewerId != null && bids.existsByAuctionIdAndBidderId(auctionId, viewerId);
        Instant now = clock.instant();

        String depositStatus = "NONE";
        if (auction.isDepositRequired() && viewerId != null && depositRepository != null) {
            depositStatus = depositRepository.findByAuctionIdAndBidderId(auctionId, viewerId)
                    .map(d -> d.getStatus().name())
                    .orElse("NONE");
        }

        Set<String> viewers = auctionViewers.computeIfAbsent(auctionId, k -> ConcurrentHashMap.newKeySet());
        if (viewerId != null) {
            viewers.add("user:" + viewerId);
        } else {
            viewers.add("guest");
        }
        int recordedViews = viewers.size();

        int uniqueBidderCount = (int) bids.countDistinctBiddersByAuctionId(auctionId);
        if (uniqueBidderCount == 0) {
            long fromRecent = recentBidsPage.getContent().stream()
                    .map(Bid::bidderId)
                    .filter(Objects::nonNull)
                    .distinct()
                    .count();
            if (fromRecent > 0) {
                uniqueBidderCount = (int) fromRecent;
            } else if (auction.getHighestBidderId() != null) {
                uniqueBidderCount = 1;
            }
        }
        int viewCount = Math.max(recordedViews, Math.max(1, uniqueBidderCount));

        return BuyerAuctionDetailResponse.fromDomain(
                auction,
                viewerId,
                isParticipating,
                recentBids,
                depositStatus,
                now,
                uniqueBidderCount,
                viewCount
        );
    }

    @Override
    @Transactional(readOnly = true)
    public AuctionSettlementResponse getAuctionSettlement(UUID auctionId, UUID viewerId, boolean isAdmin) {
        if (auctionId == null) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        Auction auction = auctions.findById(auctionId)
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

        if (!auction.canAccess(viewerId, isAdmin)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        AuctionStatus status = auction.getStatus();
        if (status == AuctionStatus.SCHEDULED || status == AuctionStatus.ACTIVE || status == AuctionStatus.ENDED) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_SETTLED);
        }
        if (status == AuctionStatus.FAILED || status == AuctionStatus.CANCELLED) {
            throw new BusinessException(AuctionErrorCode.AUCTION_SETTLEMENT_UNAVAILABLE);
        }

        String maskedWinnerName = auction.getWinnerId() != null
                ? Bid.maskBidder(auction.getWinnerId(), null)
                : null;

        return AuctionSettlementResponse.fromDomain(auction, viewerId, isAdmin, maskedWinnerName);
    }

    private Collection<AuctionStatus> resolveStatuses(String statusFilter) {
        if (statusFilter == null || statusFilter.isBlank() || statusFilter.equalsIgnoreCase("ALL")) {
            return DEFAULT_PUBLIC_STATUSES;
        }

        String normalized = statusFilter.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "LIVE", "ACTIVE" -> List.of(AuctionStatus.ACTIVE);
            case "UPCOMING", "SCHEDULED" -> List.of(AuctionStatus.SCHEDULED);
            case "ENDED" -> ENDED_STATUSES;
            case "SETTLED" -> List.of(AuctionStatus.SETTLED);
            case "COMPLETED" -> List.of(AuctionStatus.COMPLETED);
            case "UNPAID" -> List.of(AuctionStatus.UNPAID);
            case "FAILED" -> List.of(AuctionStatus.FAILED);
            case "CANCELLED" -> List.of(AuctionStatus.CANCELLED);
            default -> throw new BusinessException(new ErrorCode() {
                @Override
                public String code() { return "COMMON_VALIDATION"; }

                @Override
                public HttpStatus status() { return HttpStatus.BAD_REQUEST; }

                @Override
                public String defaultMessage() { return "Tham số status không hợp lệ: " + statusFilter; }
            });
        };
    }

    private Sort resolveSort(String sortBy) {
        if (sortBy == null || sortBy.isBlank()) {
            return Sort.by(Sort.Order.asc("endTime"), Sort.Order.desc("createdAt"));
        }

        String normalized = sortBy.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "PRICE_HIGH" -> Sort.by(Sort.Order.desc("currentPrice"), Sort.Order.asc("endTime"));
            case "PRICE_LOW" -> Sort.by(Sort.Order.asc("currentPrice"), Sort.Order.asc("endTime"));
            case "MOST_BIDS" -> Sort.by(Sort.Order.desc("bidCount"), Sort.Order.asc("endTime"));
            case "LATEST" -> Sort.by(Sort.Order.desc("createdAt"));
            case "TIME_REMAINING" -> Sort.by(Sort.Order.asc("endTime"), Sort.Order.desc("createdAt"));
            default -> throw new BusinessException(new ErrorCode() {
                @Override
                public String code() { return "COMMON_VALIDATION"; }

                @Override
                public HttpStatus status() { return HttpStatus.BAD_REQUEST; }

                @Override
                public String defaultMessage() { return "Tham số sort không hợp lệ: " + sortBy; }
            });
        };
    }
}

