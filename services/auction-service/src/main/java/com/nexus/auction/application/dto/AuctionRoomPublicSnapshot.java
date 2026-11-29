package com.nexus.auction.application.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Snapshot công khai dùng chung của phòng đấu giá để lưu cache ngắn hạn trên Redis (TTL 2–5s).
 * KHÔNG chứa dữ liệu riêng theo từng viewer (isLeading, isParticipating, isMine, myDepositStatus);
 * các trường phụ thuộc viewer và thời gian đếm ngược được tính động khi phục vụ từng request.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record AuctionRoomPublicSnapshot(
        UUID id,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String productName,
        String imageUrl,
        BigDecimal startingPrice,
        BigDecimal bidIncrement,
        BigDecimal currentPrice,
        BigDecimal minimumNextBid,
        UUID highestBidderId,
        int bidCount,
        AuctionStatus status,
        VisibilityType visibility,
        Instant startTime,
        Instant endTime,
        Instant originalEndTime,
        int extensionCount,
        int maxExtensions,
        Instant createdAt,
        BigDecimal buyNowPrice,
        BigDecimal reservePrice,
        boolean depositRequired,
        BigDecimal depositAmount,
        InspectionCertificateDto inspectionCertificate,
        Set<UUID> allowedBidderIds,
        List<CachedBidItem> recentBids,
        int uniqueBidderCount,
        String productDescription,
        String productCondition,
        String productCategory,
        String skuCode,
        String variantName,
        List<String> imageUrls,
        String sellerName,
        String sellerAvatarUrl,
        UUID sellerStoreId,
        String slug
) {
    public AuctionRoomPublicSnapshot(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productName,
            String imageUrl,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            BigDecimal currentPrice,
            BigDecimal minimumNextBid,
            UUID highestBidderId,
            int bidCount,
            AuctionStatus status,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            Instant createdAt,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            InspectionCertificateDto inspectionCertificate,
            Set<UUID> allowedBidderIds,
            List<CachedBidItem> recentBids,
            int uniqueBidderCount,
            String productDescription,
            String productCondition,
            String productCategory,
            String skuCode,
            String variantName,
            List<String> imageUrls,
            String sellerName,
            String sellerAvatarUrl,
            UUID sellerStoreId
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, currentPrice, minimumNextBid,
                highestBidderId, bidCount, status, visibility, startTime, endTime,
                originalEndTime, extensionCount, maxExtensions, createdAt,
                buyNowPrice, reservePrice, depositRequired, depositAmount,
                inspectionCertificate, allowedBidderIds, recentBids, uniqueBidderCount,
                productDescription, productCondition, productCategory, skuCode,
                variantName, imageUrls, sellerName, sellerAvatarUrl, sellerStoreId, null
        );
    }
    public AuctionRoomPublicSnapshot(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productName,
            String imageUrl,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            BigDecimal currentPrice,
            BigDecimal minimumNextBid,
            UUID highestBidderId,
            int bidCount,
            AuctionStatus status,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            Instant createdAt,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            InspectionCertificateDto inspectionCertificate,
            Set<UUID> allowedBidderIds,
            List<CachedBidItem> recentBids,
            int uniqueBidderCount
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, currentPrice, minimumNextBid,
                highestBidderId, bidCount, status, visibility, startTime, endTime,
                originalEndTime, extensionCount, maxExtensions, createdAt,
                buyNowPrice, reservePrice, depositRequired, depositAmount,
                inspectionCertificate, allowedBidderIds, recentBids, uniqueBidderCount,
                null, null, null, null, null, Collections.emptyList(), null, null, null
        );
    }
    public record CachedBidItem(
            UUID id,
            UUID auctionId,
            UUID bidderId,
            BigDecimal amount,
            BidStatus status,
            String maskedBidderName,
            Instant placedAt
    ) {
        public static CachedBidItem fromDomain(Bid bid) {
            String masked = (bid.maskedBidderName() != null && !bid.maskedBidderName().isBlank())
                    ? bid.maskedBidderName()
                    : Bid.maskBidder(bid.bidderId(), null);
            return new CachedBidItem(
                    bid.id(),
                    bid.auctionId(),
                    bid.bidderId(),
                    bid.amount(),
                    bid.status(),
                    masked,
                    bid.placedAt()
            );
        }

        public BidHistoryItemResponse toResponse(UUID viewerId) {
            boolean isMine = viewerId != null && viewerId.equals(bidderId);
            boolean isWinning = status == BidStatus.WINNING || status == BidStatus.WON;
            return new BidHistoryItemResponse(
                    id,
                    auctionId,
                    amount,
                    status,
                    maskedBidderName,
                    isMine,
                    isWinning,
                    placedAt
            );
        }
    }

    public static AuctionRoomPublicSnapshot fromDomain(Auction auction, List<Bid> recentBids, int uniqueBidderCount) {
        return fromDomain(auction, recentBids, uniqueBidderCount, null);
    }

    public static AuctionRoomPublicSnapshot fromDomain(
            Auction auction,
            List<Bid> recentBids,
            int uniqueBidderCount,
            String resolvedSellerNameFallback
    ) {
        List<CachedBidItem> bidItems = recentBids == null
                ? Collections.emptyList()
                : recentBids.stream().map(CachedBidItem::fromDomain).toList();
        Set<UUID> allowed = auction.getAllowedBidderIds() != null
                ? Set.copyOf(auction.getAllowedBidderIds())
                : Collections.emptySet();
        List<String> images = auction.getImageUrlsSnapshot() != null && !auction.getImageUrlsSnapshot().isEmpty()
                ? auction.getImageUrlsSnapshot()
                : (hasText(auction.getImageUrlSnapshot()) ? List.of(auction.getImageUrlSnapshot().trim()) : Collections.emptyList());
        String effectiveSellerName = hasText(auction.getSellerNameSnapshot())
                ? auction.getSellerNameSnapshot()
                : (hasText(resolvedSellerNameFallback) ? resolvedSellerNameFallback.trim() : null);
        return new AuctionRoomPublicSnapshot(
                auction.getId(),
                auction.getProductId(),
                auction.getSkuId(),
                auction.getSellerId(),
                auction.getProductNameSnapshot(),
                auction.getImageUrlSnapshot(),
                auction.getStartingPrice(),
                auction.getBidIncrement(),
                auction.getCurrentPrice(),
                auction.minimumNextBid(),
                auction.getHighestBidderId(),
                auction.getBidCount(),
                auction.getStatus(),
                auction.getVisibility(),
                auction.getStartTime(),
                auction.getEndTime(),
                auction.getOriginalEndTime(),
                auction.getExtensionCount(),
                auction.getMaxExtensions() != null ? auction.getMaxExtensions() : Auction.DEFAULT_MAX_EXTENSIONS,
                auction.getCreatedAt(),
                auction.getBuyNowPrice(),
                auction.getReservePrice(),
                auction.isDepositRequired(),
                auction.getDepositAmount(),
                InspectionCertificateDto.fromDomain(auction.getCertificate()),
                allowed,
                bidItems,
                Math.max(0, uniqueBidderCount),
                auction.getProductDescriptionSnapshot(),
                auction.getProductConditionSnapshot(),
                auction.getProductCategorySnapshot(),
                auction.getSkuCodeSnapshot(),
                auction.getVariantNameSnapshot(),
                images,
                effectiveSellerName,
                auction.getSellerAvatarUrlSnapshot(),
                auction.getSellerStoreIdSnapshot(),
                auction.getSlug()
        );
    }

    /**
     * Đồng bộ logic BR-07 fail-closed của {@link Auction#canAccess(UUID, boolean)}.
     */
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

    public boolean containsBidderInRecentBids(UUID viewerId) {
        if (viewerId == null) {
            return false;
        }
        if (viewerId.equals(highestBidderId)) {
            return true;
        }
        if (recentBids == null || recentBids.isEmpty()) {
            return false;
        }
        for (CachedBidItem item : recentBids) {
            if (viewerId.equals(item.bidderId())) {
                return true;
            }
        }
        return false;
    }

    public BuyerAuctionDetailResponse toDetailResponse(
            UUID viewerId,
            boolean isParticipating,
            String myDepositStatus,
            Instant now,
            int viewCount
    ) {
        Instant effectiveNow = now != null ? now : Instant.now();
        long endsInSec = endTime != null ? Math.max(0L, Duration.between(effectiveNow, endTime).getSeconds()) : 0L;
        long startsInSec = startTime != null ? Math.max(0L, Duration.between(effectiveNow, startTime).getSeconds()) : 0L;
        boolean leading = viewerId != null && viewerId.equals(highestBidderId);
        String maskedBidder = highestBidderId != null ? Bid.maskBidder(highestBidderId, null) : null;
        List<BidHistoryItemResponse> mappedBids = recentBids == null
                ? Collections.emptyList()
                : recentBids.stream().map(item -> item.toResponse(viewerId)).toList();
        Boolean reserveMet = (reservePrice == null)
                ? null
                : (currentPrice != null && currentPrice.compareTo(reservePrice) >= 0);

        List<String> effectiveImages = imageUrls != null && !imageUrls.isEmpty()
                ? imageUrls
                : (hasText(imageUrl) ? List.of(imageUrl.trim()) : Collections.emptyList());
        SellerSnapshotDto sellerSnapshot = (sellerId != null && (hasText(sellerName) || hasText(sellerAvatarUrl) || sellerStoreId != null))
                ? new SellerSnapshotDto(sellerId, sellerStoreId, sellerName, sellerAvatarUrl)
                : null;

        return new BuyerAuctionDetailResponse(
                id,
                productId,
                skuId,
                sellerId,
                productName,
                imageUrl,
                startingPrice,
                bidIncrement,
                currentPrice,
                minimumNextBid,
                bidCount,
                status,
                visibility,
                startTime,
                endTime,
                originalEndTime,
                extensionCount,
                maxExtensions,
                endsInSec,
                startsInSec,
                leading,
                isParticipating,
                maskedBidder,
                mappedBids,
                createdAt,
                buyNowPrice,
                depositRequired,
                depositAmount,
                reserveMet,
                myDepositStatus != null ? myDepositStatus : "NONE",
                inspectionCertificate,
                Math.max(0, uniqueBidderCount),
                Math.max(0, viewCount),
                productDescription,
                productCondition,
                productCategory,
                skuCode,
                variantName,
                effectiveImages,
                sellerSnapshot,
                slug
        );
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
