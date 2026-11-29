package com.nexus.auction.application.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.Bid;
import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record BuyerAuctionDetailResponse(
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
        int bidCount,
        AuctionStatus status,
        VisibilityType visibility,
        Instant startTime,
        Instant endTime,
        Instant originalEndTime,
        int extensionCount,
        int maxExtensions,
        long endsInSeconds,
        long startsInSeconds,
        boolean isLeading,
        boolean isParticipating,
        String maskedHighestBidder,
        List<BidHistoryItemResponse> recentBids,
        Instant createdAt,
        BigDecimal buyNowPrice,
        boolean depositRequired,
        BigDecimal depositAmount,
        Boolean reserveMet,
        String myDepositStatus,
        @JsonProperty("inspection_certificate")
        InspectionCertificateDto inspectionCertificate,
        int uniqueBidderCount,
        int viewCount,
        String description,
        String productCondition,
        String category,
        String skuCode,
        String variantName,
        List<String> images,
        SellerSnapshotDto seller,
        String slug
) {
    /**
     * Constructor 40 tham số tương thích ngược.
     */
    public BuyerAuctionDetailResponse(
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
            int bidCount,
            AuctionStatus status,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            long endsInSeconds,
            long startsInSeconds,
            boolean isLeading,
            boolean isParticipating,
            String maskedHighestBidder,
            List<BidHistoryItemResponse> recentBids,
            Instant createdAt,
            BigDecimal buyNowPrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            Boolean reserveMet,
            String myDepositStatus,
            InspectionCertificateDto inspectionCertificate,
            int uniqueBidderCount,
            int viewCount,
            String description,
            String productCondition,
            String category,
            String skuCode,
            String variantName,
            List<String> images,
            SellerSnapshotDto seller
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, currentPrice, minimumNextBid, bidCount,
                status, visibility, startTime, endTime, originalEndTime, extensionCount,
                maxExtensions, endsInSeconds, startsInSeconds, isLeading, isParticipating,
                maskedHighestBidder, recentBids, createdAt, buyNowPrice, depositRequired,
                depositAmount, reserveMet, myDepositStatus, inspectionCertificate, uniqueBidderCount, viewCount,
                description, productCondition, category, skuCode, variantName, images, seller, null
        );
    }
    /**
     * Constructor 25 tham số tương thích ngược với các test hiện hữu.
     */
    public BuyerAuctionDetailResponse(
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
            int bidCount,
            AuctionStatus status,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            long endsInSeconds,
            long startsInSeconds,
            boolean isLeading,
            boolean isParticipating,
            String maskedHighestBidder,
            List<BidHistoryItemResponse> recentBids,
            Instant createdAt
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, currentPrice, minimumNextBid, bidCount,
                status, visibility, startTime, endTime, originalEndTime, extensionCount,
                maxExtensions, endsInSeconds, startsInSeconds, isLeading, isParticipating,
                maskedHighestBidder, recentBids, createdAt, null, false, null, null, "NONE", null, 0, 0,
                null, null, null, null, null, Collections.emptyList(), null
        );
    }

    /**
     * Constructor 26 tham số tương thích ngược với các test chứng chỉ kiểm định.
     */
    public BuyerAuctionDetailResponse(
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
            int bidCount,
            AuctionStatus status,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            long endsInSeconds,
            long startsInSeconds,
            boolean isLeading,
            boolean isParticipating,
            String maskedHighestBidder,
            List<BidHistoryItemResponse> recentBids,
            Instant createdAt,
            InspectionCertificateDto inspectionCertificate
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, currentPrice, minimumNextBid, bidCount,
                status, visibility, startTime, endTime, originalEndTime, extensionCount,
                maxExtensions, endsInSeconds, startsInSeconds, isLeading, isParticipating,
                maskedHighestBidder, recentBids, createdAt, null, false, null, null, "NONE", inspectionCertificate, 0, 0,
                null, null, null, null, null, Collections.emptyList(), null
        );
    }

    /**
     * Constructor 31 tham số tương thích ngược.
     */
    public BuyerAuctionDetailResponse(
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
            int bidCount,
            AuctionStatus status,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            long endsInSeconds,
            long startsInSeconds,
            boolean isLeading,
            boolean isParticipating,
            String maskedHighestBidder,
            List<BidHistoryItemResponse> recentBids,
            Instant createdAt,
            BigDecimal buyNowPrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            Boolean reserveMet,
            String myDepositStatus,
            InspectionCertificateDto inspectionCertificate
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, currentPrice, minimumNextBid, bidCount,
                status, visibility, startTime, endTime, originalEndTime, extensionCount,
                maxExtensions, endsInSeconds, startsInSeconds, isLeading, isParticipating,
                maskedHighestBidder, recentBids, createdAt, buyNowPrice, depositRequired,
                depositAmount, reserveMet, myDepositStatus, inspectionCertificate, 0, 0,
                null, null, null, null, null, Collections.emptyList(), null
        );
    }

    /**
     * Constructor 33 tham số tương thích ngược.
     */
    public BuyerAuctionDetailResponse(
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
            int bidCount,
            AuctionStatus status,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            long endsInSeconds,
            long startsInSeconds,
            boolean isLeading,
            boolean isParticipating,
            String maskedHighestBidder,
            List<BidHistoryItemResponse> recentBids,
            Instant createdAt,
            BigDecimal buyNowPrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            Boolean reserveMet,
            String myDepositStatus,
            InspectionCertificateDto inspectionCertificate,
            int uniqueBidderCount,
            int viewCount
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, currentPrice, minimumNextBid, bidCount,
                status, visibility, startTime, endTime, originalEndTime, extensionCount,
                maxExtensions, endsInSeconds, startsInSeconds, isLeading, isParticipating,
                maskedHighestBidder, recentBids, createdAt, buyNowPrice, depositRequired,
                depositAmount, reserveMet, myDepositStatus, inspectionCertificate, uniqueBidderCount, viewCount,
                null, null, null, null, null, Collections.emptyList(), null
        );
    }

    public static BuyerAuctionDetailResponse fromDomain(
            Auction a,
            UUID viewerId,
            boolean isParticipating,
            List<BidHistoryItemResponse> recentBids,
            String myDepositStatus,
            Instant now
    ) {
        return fromDomain(a, viewerId, isParticipating, recentBids, myDepositStatus, now, 0, 0);
    }

    public static BuyerAuctionDetailResponse fromDomain(
            Auction a,
            UUID viewerId,
            boolean isParticipating,
            List<BidHistoryItemResponse> recentBids,
            String myDepositStatus,
            Instant now,
            int uniqueBidderCount,
            int viewCount
    ) {
        if (a == null) {
            return null;
        }
        Instant effectiveNow = now != null ? now : Instant.now();
        long endsInSec = a.getEndTime() != null ? Math.max(0L, Duration.between(effectiveNow, a.getEndTime()).getSeconds()) : 0L;
        long startsInSec = a.getStartTime() != null ? Math.max(0L, Duration.between(effectiveNow, a.getStartTime()).getSeconds()) : 0L;
        boolean leading = viewerId != null && viewerId.equals(a.getHighestBidderId());
        String maskedBidder = a.getHighestBidderId() != null ? Bid.maskBidder(a.getHighestBidderId(), null) : null;
        List<BidHistoryItemResponse> bids = recentBids != null ? recentBids : Collections.emptyList();
        Boolean reserveMet = (a.getReservePrice() == null) ? null : (a.getCurrentPrice() != null && a.getCurrentPrice().compareTo(a.getReservePrice()) >= 0);

        List<String> effectiveImages = a.getImageUrlsSnapshot() != null && !a.getImageUrlsSnapshot().isEmpty()
                ? a.getImageUrlsSnapshot()
                : (a.getImageUrlSnapshot() != null && !a.getImageUrlSnapshot().isBlank()
                        ? List.of(a.getImageUrlSnapshot().trim())
                        : Collections.emptyList());
        SellerSnapshotDto sellerSnapshot = (a.getSellerId() != null
                && ((a.getSellerNameSnapshot() != null && !a.getSellerNameSnapshot().isBlank())
                        || (a.getSellerAvatarUrlSnapshot() != null && !a.getSellerAvatarUrlSnapshot().isBlank())
                        || a.getSellerStoreIdSnapshot() != null))
                ? new SellerSnapshotDto(
                        a.getSellerId(),
                        a.getSellerStoreIdSnapshot(),
                        a.getSellerNameSnapshot(),
                        a.getSellerAvatarUrlSnapshot()
                )
                : null;

        return new BuyerAuctionDetailResponse(
                a.getId(),
                a.getProductId(),
                a.getSkuId(),
                a.getSellerId(),
                a.getProductNameSnapshot(),
                a.getImageUrlSnapshot(),
                a.getStartingPrice(),
                a.getBidIncrement(),
                a.getCurrentPrice(),
                a.minimumNextBid(),
                a.getBidCount(),
                a.getStatus(),
                a.getVisibility(),
                a.getStartTime(),
                a.getEndTime(),
                a.getOriginalEndTime(),
                a.getExtensionCount(),
                a.getMaxExtensions() != null ? a.getMaxExtensions() : 2,
                endsInSec,
                startsInSec,
                leading,
                isParticipating,
                maskedBidder,
                bids,
                a.getCreatedAt(),
                a.getBuyNowPrice(),
                a.isDepositRequired(),
                a.getDepositAmount(),
                reserveMet,
                myDepositStatus != null ? myDepositStatus : "NONE",
                InspectionCertificateDto.fromDomain(a.getCertificate()),
                Math.max(0, uniqueBidderCount),
                Math.max(0, viewCount),
                a.getProductDescriptionSnapshot(),
                a.getProductConditionSnapshot(),
                a.getProductCategorySnapshot(),
                a.getSkuCodeSnapshot(),
                a.getVariantNameSnapshot(),
                effectiveImages,
                sellerSnapshot,
                a.getSlug()
        );
    }

    public static BuyerAuctionDetailResponse fromDomain(
            Auction a,
            UUID viewerId,
            boolean isParticipating,
            List<BidHistoryItemResponse> recentBids,
            Instant now
    ) {
        return fromDomain(a, viewerId, isParticipating, recentBids, null, now);
    }

    // Frontend compatibility aliases
    @JsonProperty("title")
    public String title() {
        return productName;
    }

    @JsonProperty("image")
    public String image() {
        return imageUrl;
    }

    @JsonProperty("min_next_bid")
    public BigDecimal minNextBid() {
        return minimumNextBid;
    }

    @JsonProperty("ends_in_ms")
    public long endsInMs() {
        return endsInSeconds * 1000L;
    }

    @JsonProperty("is_winning")
    public boolean isWinning() {
        return isLeading;
    }

    @JsonProperty("seller_id")
    public UUID sellerId() {
        return sellerId;
    }

    @JsonProperty("bidder_count")
    public int bidderCount() {
        return uniqueBidderCount;
    }

    @JsonProperty("viewer_count")
    public int viewerCount() {
        return viewCount;
    }
}
