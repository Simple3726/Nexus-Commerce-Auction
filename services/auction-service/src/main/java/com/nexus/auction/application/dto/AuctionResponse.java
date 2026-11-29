package com.nexus.auction.application.dto;

import com.fasterxml.jackson.annotation.JsonAnyGetter;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record AuctionResponse(
        UUID id,
        UUID productId,
        UUID skuId,
        UUID sellerId,
        String productName,
        String imageUrl,
        BigDecimal startingPrice,
        BigDecimal bidIncrement,
        VisibilityType visibility,
        BigDecimal currentPrice,
        UUID highestBidderId,
        int bidCount,
        Instant startTime,
        Instant endTime,
        Instant originalEndTime,
        int extensionCount,
        int maxExtensions,
        AuctionStatus status,
        Instant cancelledAt,
        UUID cancelledBy,
        String cancelReason,
        Boolean cancelledByAdmin,
        UUID winnerId,
        BigDecimal finalPrice,
        Instant settledAt,
        Instant paymentDeadlineAt,
        PaymentStatus paymentStatus,
        String reservationId,
        Set<UUID> allowedBidderIds,
        Instant createdAt,
        Instant updatedAt,
        BigDecimal buyNowPrice,
        BigDecimal reservePrice,
        boolean depositRequired,
        BigDecimal depositAmount,
        boolean endedByBuyNow,
        String failReason,
        @JsonProperty("inspection_certificate")
        InspectionCertificateDto inspectionCertificate,
        String sellerName,
        String skuCode,
        String slug
) {
    /**
     * Constructor 40 tham số tương thích ngược.
     */
    public AuctionResponse(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productName,
            String imageUrl,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            BigDecimal currentPrice,
            UUID highestBidderId,
            int bidCount,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            AuctionStatus status,
            Instant cancelledAt,
            UUID cancelledBy,
            String cancelReason,
            Boolean cancelledByAdmin,
            UUID winnerId,
            BigDecimal finalPrice,
            Instant settledAt,
            Instant paymentDeadlineAt,
            PaymentStatus paymentStatus,
            String reservationId,
            Set<UUID> allowedBidderIds,
            Instant createdAt,
            Instant updatedAt,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            boolean endedByBuyNow,
            String failReason,
            InspectionCertificateDto inspectionCertificate,
            String sellerName,
            String skuCode
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, visibility, currentPrice, highestBidderId, bidCount,
                startTime, endTime, originalEndTime, extensionCount, maxExtensions, status,
                cancelledAt, cancelledBy, cancelReason, cancelledByAdmin, winnerId, finalPrice,
                settledAt, paymentDeadlineAt, paymentStatus, reservationId, allowedBidderIds,
                createdAt, updatedAt, buyNowPrice, reservePrice, depositRequired, depositAmount,
                endedByBuyNow, failReason, inspectionCertificate, sellerName, skuCode, null
        );
    }
    /**
     * Constructor 31 tham số tương thích ngược với các test hiện hữu.
     */
    public AuctionResponse(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productName,
            String imageUrl,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            BigDecimal currentPrice,
            UUID highestBidderId,
            int bidCount,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            AuctionStatus status,
            Instant cancelledAt,
            UUID cancelledBy,
            String cancelReason,
            Boolean cancelledByAdmin,
            UUID winnerId,
            BigDecimal finalPrice,
            Instant settledAt,
            Instant paymentDeadlineAt,
            PaymentStatus paymentStatus,
            String reservationId,
            Set<UUID> allowedBidderIds,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, visibility, currentPrice, highestBidderId, bidCount,
                startTime, endTime, originalEndTime, extensionCount, maxExtensions, status,
                cancelledAt, cancelledBy, cancelReason, cancelledByAdmin, winnerId, finalPrice,
                settledAt, paymentDeadlineAt, paymentStatus, reservationId, allowedBidderIds,
                createdAt, updatedAt, null, null, false, null, false, null, null, null, null
        );
    }

    /**
     * Constructor 32 tham số tương thích ngược với các test chứng chỉ kiểm định.
     */
    public AuctionResponse(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productName,
            String imageUrl,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            BigDecimal currentPrice,
            UUID highestBidderId,
            int bidCount,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            AuctionStatus status,
            Instant cancelledAt,
            UUID cancelledBy,
            String cancelReason,
            Boolean cancelledByAdmin,
            UUID winnerId,
            BigDecimal finalPrice,
            Instant settledAt,
            Instant paymentDeadlineAt,
            PaymentStatus paymentStatus,
            String reservationId,
            Set<UUID> allowedBidderIds,
            Instant createdAt,
            Instant updatedAt,
            InspectionCertificateDto inspectionCertificate
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, visibility, currentPrice, highestBidderId, bidCount,
                startTime, endTime, originalEndTime, extensionCount, maxExtensions, status,
                cancelledAt, cancelledBy, cancelReason, cancelledByAdmin, winnerId, finalPrice,
                settledAt, paymentDeadlineAt, paymentStatus, reservationId, allowedBidderIds,
                createdAt, updatedAt, null, null, false, null, false, null, inspectionCertificate, null, null
        );
    }

    /**
     * Constructor 38 tham số tương thích ngược.
     */
    public AuctionResponse(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productName,
            String imageUrl,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            BigDecimal currentPrice,
            UUID highestBidderId,
            int bidCount,
            Instant startTime,
            Instant endTime,
            Instant originalEndTime,
            int extensionCount,
            int maxExtensions,
            AuctionStatus status,
            Instant cancelledAt,
            UUID cancelledBy,
            String cancelReason,
            Boolean cancelledByAdmin,
            UUID winnerId,
            BigDecimal finalPrice,
            Instant settledAt,
            Instant paymentDeadlineAt,
            PaymentStatus paymentStatus,
            String reservationId,
            Set<UUID> allowedBidderIds,
            Instant createdAt,
            Instant updatedAt,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            boolean endedByBuyNow,
            String failReason,
            InspectionCertificateDto inspectionCertificate
    ) {
        this(
                id, productId, skuId, sellerId, productName, imageUrl,
                startingPrice, bidIncrement, visibility, currentPrice, highestBidderId, bidCount,
                startTime, endTime, originalEndTime, extensionCount, maxExtensions, status,
                cancelledAt, cancelledBy, cancelReason, cancelledByAdmin, winnerId, finalPrice,
                settledAt, paymentDeadlineAt, paymentStatus, reservationId, allowedBidderIds,
                createdAt, updatedAt, buyNowPrice, reservePrice, depositRequired, depositAmount,
                endedByBuyNow, failReason, inspectionCertificate, null, null
        );
    }

    @JsonProperty("productNameSnapshot")
    public String getProductNameSnapshotCamel() {
        return productName;
    }

    @JsonProperty("product_name_snapshot")
    public String getProductNameSnapshotSnake() {
        return productName;
    }

    @JsonProperty("imageUrlSnapshot")
    public String getImageUrlSnapshotCamel() {
        return imageUrl;
    }

    @JsonProperty("image_url_snapshot")
    public String getImageUrlSnapshotSnake() {
        return imageUrl;
    }

    @JsonAnyGetter
    public Map<String, Object> camelCaseAliases() {
        Map<String, Object> aliases = new LinkedHashMap<>();
        if (sellerName != null) {
            aliases.put("sellerName", sellerName);
        }
        if (skuCode != null) {
            aliases.put("skuCode", skuCode);
        }
        return aliases;
    }

    public static AuctionResponse fromDomain(Auction a) {
        if (a == null) {
            return null;
        }
        return fromDomain(a, a.getProductNameSnapshot(), a.getImageUrlSnapshot(), a.getSellerNameSnapshot(), a.getSkuCodeSnapshot());
    }

    public static AuctionResponse fromDomain(
            Auction a,
            String productNameSnapshot,
            String imageUrlSnapshot,
            String sellerName,
            String skuCode
    ) {
        if (a == null) {
            return null;
        }
        return new AuctionResponse(
                a.getId(),
                a.getProductId(),
                a.getSkuId(),
                a.getSellerId(),
                productNameSnapshot,
                imageUrlSnapshot,
                a.getStartingPrice(),
                a.getBidIncrement(),
                a.getVisibility(),
                a.getCurrentPrice(),
                a.getHighestBidderId(),
                a.getBidCount(),
                a.getStartTime(),
                a.getEndTime(),
                a.getOriginalEndTime(),
                a.getExtensionCount(),
                a.getMaxExtensions() != null ? a.getMaxExtensions() : 2,
                a.getStatus(),
                a.getCancelledAt(),
                a.getCancelledBy(),
                a.getCancelReason(),
                a.getCancelledByAdmin(),
                a.getWinnerId(),
                a.getFinalPrice(),
                a.getSettledAt(),
                a.getPaymentDeadlineAt(),
                a.getPaymentStatus(),
                a.getReservationId(),
                a.getAllowedBidderIds(),
                a.getCreatedAt(),
                a.getUpdatedAt(),
                a.getBuyNowPrice(),
                a.getReservePrice(),
                a.isDepositRequired(),
                a.getDepositAmount(),
                a.isEndedByBuyNow(),
                a.getFailReason(),
                InspectionCertificateDto.fromDomain(a.getCertificate()),
                sellerName,
                skuCode,
                a.getSlug()
        );
    }
}
