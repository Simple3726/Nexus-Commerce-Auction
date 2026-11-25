package com.nexus.auction.application.dto;

import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.VisibilityType;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;

/**
 * Snapshot ngắn hạn danh sách lượt đặt giá công khai của 1 phòng đấu giá (TTL 2–5s trên Redis).
 * Lưu kèm quyền truy cập (visibility, sellerId, allowedBidderIds) để kiểm tra fail-closed BR-07
 * mà không cần query lại DB khi cache hit.
 */
public record AuctionBidsPageSnapshot(
        UUID auctionId,
        UUID sellerId,
        VisibilityType visibility,
        Set<UUID> allowedBidderIds,
        List<AuctionRoomPublicSnapshot.CachedBidItem> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext
) {
    public static AuctionBidsPageSnapshot fromDomain(Auction auction, Page<Bid> pagedBids) {
        List<AuctionRoomPublicSnapshot.CachedBidItem> cachedItems = pagedBids.getContent().stream()
                .map(AuctionRoomPublicSnapshot.CachedBidItem::fromDomain)
                .toList();
        Set<UUID> allowed = auction.getAllowedBidderIds() != null
                ? Set.copyOf(auction.getAllowedBidderIds())
                : Collections.emptySet();
        return new AuctionBidsPageSnapshot(
                auction.getId(),
                auction.getSellerId(),
                auction.getVisibility(),
                allowed,
                cachedItems,
                pagedBids.getNumber() + 1,
                pagedBids.getSize(),
                pagedBids.getTotalElements(),
                pagedBids.getTotalPages(),
                pagedBids.hasNext()
        );
    }

    public boolean canAccess(UUID viewerId, boolean isAdmin) {
        if (visibility == VisibilityType.PUBLIC) {
            return true;
        }
        if (isAdmin) {
            return true;
        }
        if (viewerId == null) {
            return false;
        }
        if (Objects.equals(sellerId, viewerId)) {
            return true;
        }
        return allowedBidderIds != null && allowedBidderIds.contains(viewerId);
    }

    public PageResponse<BidHistoryItemResponse> toPageResponse(UUID viewerId) {
        List<BidHistoryItemResponse> mapped = items == null
                ? Collections.emptyList()
                : items.stream().map(item -> item.toResponse(viewerId)).toList();
        return new PageResponse<>(mapped, page, size, totalElements, totalPages, hasNext);
    }
}
