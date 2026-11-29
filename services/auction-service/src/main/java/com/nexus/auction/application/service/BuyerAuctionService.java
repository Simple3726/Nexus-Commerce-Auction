package com.nexus.auction.application.service;

import com.nexus.auction.application.dto.AuctionRoomPublicSnapshot;
import com.nexus.auction.application.dto.AuctionSettlementResponse;
import com.nexus.auction.application.dto.BidHistoryItemResponse;
import com.nexus.auction.application.dto.BuyerAuctionDetailResponse;
import com.nexus.auction.application.dto.BuyerAuctionSummaryResponse;
import com.nexus.auction.application.dto.PageResponse;
import com.nexus.auction.application.port.in.BuyerAuctionUseCase;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.BidRepository;
import com.nexus.auction.application.port.out.SellerProfilePort;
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
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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

    private static final Logger log = LoggerFactory.getLogger(BuyerAuctionService.class);

    private final AuctionRepository auctions;
    private final BidRepository bids;
    private final Clock clock;
    private final com.nexus.auction.application.port.out.AuctionDepositRepository depositRepository;
    private final Map<UUID, Set<String>> auctionViewers = new ConcurrentHashMap<>();
    private AuctionRoomCache roomCache;
    private SellerProfilePort sellerProfilePort;

    @Autowired(required = false)
    public void setRoomCache(AuctionRoomCache roomCache) {
        this.roomCache = roomCache;
    }

    @Autowired(required = false)
    public void setSellerProfilePort(SellerProfilePort sellerProfilePort) {
        this.sellerProfilePort = sellerProfilePort;
    }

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
    public BuyerAuctionDetailResponse getAuctionDetailBySlug(String slug, UUID viewerId, boolean isAdmin) {
        if (slug == null || slug.isBlank()) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }
        String normalizedSlug = slug.trim().toLowerCase(Locale.ROOT);
        UUID auctionId = auctions.findIdBySlug(normalizedSlug)
                .or(() -> auctions.findBySlug(normalizedSlug).map(Auction::getId))
                .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));
        return getAuctionDetail(auctionId, viewerId, isAdmin);
    }

    @Override
    public BuyerAuctionDetailResponse getAuctionDetail(UUID auctionId, UUID viewerId, boolean isAdmin) {
        if (auctionId == null) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        Optional<AuctionRoomPublicSnapshot> cachedOpt = readPublicSnapshotSafely(auctionId);
        boolean cacheHit = cachedOpt.isPresent();
        AuctionRoomPublicSnapshot snapshot;

        if (cacheHit) {
            snapshot = cachedOpt.get();
        } else {
            Auction auction = auctions.findById(auctionId)
                    .orElseThrow(() -> new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND));

            if (!auction.canAccess(viewerId, isAdmin)) {
                throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
            }

            Page<Bid> recentBidsPage = bids.findByAuctionIdPaged(
                    auctionId,
                    PageRequest.of(0, 20, Sort.by(Sort.Order.desc("amount"), Sort.Order.asc("placedAt")))
            );
            List<Bid> recentBidDomain = recentBidsPage.getContent();

            int uniqueBidderCount = (int) bids.countDistinctBiddersByAuctionId(auctionId);
            if (uniqueBidderCount == 0) {
                long fromRecent = recentBidDomain.stream()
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

            String sellerNameFallback = null;
            if ((auction.getSellerNameSnapshot() == null || auction.getSellerNameSnapshot().isBlank())
                    && sellerProfilePort != null
                    && auction.getSellerId() != null) {
                try {
                    Map<UUID, String> names = sellerProfilePort.getSellerNamesByIds(List.of(auction.getSellerId()));
                    if (names != null) {
                        sellerNameFallback = names.get(auction.getSellerId());
                    }
                } catch (Exception ex) {
                    log.warn("Best-effort seller lookup failed for auction={} sellerId={}: {}",
                            auctionId, auction.getSellerId(), ex.getMessage());
                }
            }

            snapshot = AuctionRoomPublicSnapshot.fromDomain(auction, recentBidDomain, uniqueBidderCount, sellerNameFallback);
            writePublicSnapshotSafely(auctionId, snapshot);
        }

        if (!snapshot.canAccess(viewerId, isAdmin)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_FOUND);
        }

        boolean isParticipating = resolveIsParticipating(auctionId, viewerId, snapshot, cacheHit);
        String depositStatus = resolveDepositStatus(auctionId, viewerId, snapshot);
        int viewCount = recordAndComputeViewCount(auctionId, viewerId, snapshot.uniqueBidderCount());
        Instant now = clock.instant();

        return snapshot.toDetailResponse(
                viewerId,
                isParticipating,
                depositStatus,
                now,
                viewCount
        );
    }

    private boolean resolveIsParticipating(
            UUID auctionId,
            UUID viewerId,
            AuctionRoomPublicSnapshot snapshot,
            boolean cacheHit
    ) {
        if (viewerId == null) {
            return false;
        }
        if (cacheHit) {
            if (snapshot.containsBidderInRecentBids(viewerId)) {
                return true;
            }
            int cachedCount = snapshot.recentBids() != null ? snapshot.recentBids().size() : 0;
            if (snapshot.bidCount() <= cachedCount) {
                return false;
            }
        }
        return bids.existsByAuctionIdAndBidderId(auctionId, viewerId);
    }

    private String resolveDepositStatus(UUID auctionId, UUID viewerId, AuctionRoomPublicSnapshot snapshot) {
        if (!snapshot.depositRequired() || viewerId == null || depositRepository == null) {
            return "NONE";
        }
        Optional<String> cachedDeposit = readDepositStatusSafely(auctionId, viewerId);
        if (cachedDeposit.isPresent()) {
            return cachedDeposit.get();
        }
        String status = depositRepository.findByAuctionIdAndBidderId(auctionId, viewerId)
                .map(d -> d.getStatus().name())
                .orElse("NONE");
        writeDepositStatusSafely(auctionId, viewerId, status);
        return status;
    }

    private int recordAndComputeViewCount(UUID auctionId, UUID viewerId, int uniqueBidderCount) {
        Set<String> viewers = auctionViewers.computeIfAbsent(auctionId, k -> ConcurrentHashMap.newKeySet());
        if (viewerId != null) {
            viewers.add("user:" + viewerId);
        } else {
            viewers.add("guest");
        }
        int recordedViews = viewers.size();
        return Math.max(recordedViews, Math.max(1, uniqueBidderCount));
    }

    private Optional<AuctionRoomPublicSnapshot> readPublicSnapshotSafely(UUID auctionId) {
        if (roomCache == null) {
            return Optional.empty();
        }
        try {
            return roomCache.getPublicSnapshot(auctionId);
        } catch (Exception ex) {
            log.warn("Failed reading auction room cache for {}, falling back to DB: {}", auctionId, ex.getMessage());
            return Optional.empty();
        }
    }

    private void writePublicSnapshotSafely(UUID auctionId, AuctionRoomPublicSnapshot snapshot) {
        if (roomCache == null) {
            return;
        }
        try {
            roomCache.putPublicSnapshot(auctionId, snapshot);
        } catch (Exception ex) {
            log.warn("Failed writing auction room cache for {}: {}", auctionId, ex.getMessage());
        }
    }

    private Optional<String> readDepositStatusSafely(UUID auctionId, UUID viewerId) {
        if (roomCache == null) {
            return Optional.empty();
        }
        try {
            return roomCache.getDepositStatus(auctionId, viewerId);
        } catch (Exception ex) {
            log.warn("Failed reading deposit status cache for auction={} viewer={}: {}", auctionId, viewerId, ex.getMessage());
            return Optional.empty();
        }
    }

    private void writeDepositStatusSafely(UUID auctionId, UUID viewerId, String status) {
        if (roomCache == null) {
            return;
        }
        try {
            roomCache.putDepositStatus(auctionId, viewerId, status);
        } catch (Exception ex) {
            log.warn("Failed writing deposit status cache for auction={} viewer={}: {}", auctionId, viewerId, ex.getMessage());
        }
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

