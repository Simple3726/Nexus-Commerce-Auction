package com.nexus.auction.infrastructure.persistence.entity;

import com.nexus.auction.domain.model.AuctionSlugGenerator;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * JPA Entity ánh xạ đầy đủ 30 cột của bảng auctions (V1 + V2),
 * bao gồm Optimistic Locking (@Version), Audit hủy phiên, quyết toán và reservation_id.
 */
@Entity
@Table(name = "auctions")
public class AuctionEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "slug", nullable = false, unique = true, length = 200)
    private String slug;

    @Column(name = "product_id", nullable = false)
    private UUID productId;

    @Column(name = "sku_id", nullable = false)
    private UUID skuId;

    @Column(name = "seller_id", nullable = false)
    private UUID sellerId;

    @Column(name = "product_name_snapshot", length = 255)
    private String productNameSnapshot;

    @Column(name = "image_url_snapshot", columnDefinition = "TEXT")
    private String imageUrlSnapshot;

    @Column(name = "product_description_snapshot", columnDefinition = "TEXT")
    private String productDescriptionSnapshot;

    @Column(name = "product_condition_snapshot", length = 50)
    private String productConditionSnapshot;

    @Column(name = "product_category_snapshot", length = 255)
    private String productCategorySnapshot;

    @Column(name = "sku_code_snapshot", length = 100)
    private String skuCodeSnapshot;

    @Column(name = "variant_name_snapshot", length = 255)
    private String variantNameSnapshot;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "image_urls_snapshot", columnDefinition = "jsonb")
    private String imageUrlsSnapshot;

    @Column(name = "seller_name_snapshot", length = 255)
    private String sellerNameSnapshot;

    @Column(name = "seller_avatar_url_snapshot", columnDefinition = "TEXT")
    private String sellerAvatarUrlSnapshot;

    @Column(name = "seller_store_id_snapshot")
    private UUID sellerStoreIdSnapshot;

    @Column(name = "starting_price", nullable = false, precision = 19, scale = 2)
    private BigDecimal startingPrice;

    @Column(name = "bid_increment", nullable = false, precision = 19, scale = 2)
    private BigDecimal bidIncrement;

    @Enumerated(EnumType.STRING)
    @Column(name = "visibility", nullable = false)
    private VisibilityType visibility = VisibilityType.PUBLIC;

    @Column(name = "current_price", nullable = false, precision = 19, scale = 2)
    private BigDecimal currentPrice;

    @Column(name = "highest_bidder_id")
    private UUID highestBidderId;

    @Column(name = "bid_count", nullable = false)
    private int bidCount;

    @Column(name = "start_time", nullable = false)
    private Instant startTime;

    @Column(name = "end_time", nullable = false)
    private Instant endTime;

    @Column(name = "original_end_time", nullable = false)
    private Instant originalEndTime;

    @Column(name = "extension_count", nullable = false)
    private int extensionCount;

    @Column(name = "max_extensions")
    private Integer maxExtensions = 2;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private AuctionStatus status = AuctionStatus.SCHEDULED;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Column(name = "cancelled_by")
    private UUID cancelledBy;

    @Column(name = "cancel_reason", length = 500)
    private String cancelReason;

    @Column(name = "cancelled_by_admin")
    private Boolean cancelledByAdmin;

    @Column(name = "winner_id")
    private UUID winnerId;

    @Column(name = "final_price", precision = 19, scale = 2)
    private BigDecimal finalPrice;

    @Column(name = "settled_at")
    private Instant settledAt;

    @Column(name = "payment_deadline_at")
    private Instant paymentDeadlineAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_status")
    private PaymentStatus paymentStatus;

    @Column(name = "reservation_id", length = 100)
    private String reservationId;

    @Column(name = "buy_now_price", precision = 19, scale = 2)
    private BigDecimal buyNowPrice;

    @Column(name = "reserve_price", precision = 19, scale = 2)
    private BigDecimal reservePrice;

    @Column(name = "deposit_required", nullable = false)
    private boolean depositRequired = false;

    @Column(name = "deposit_amount", precision = 19, scale = 2)
    private BigDecimal depositAmount;

    @Column(name = "ended_by_buy_now", nullable = false)
    private boolean endedByBuyNow = false;

    @Column(name = "fail_reason", length = 50)
    private String failReason;

    @Version
    @Column(name = "version", nullable = false)
    private int version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "certificate_code", length = 100)
    private String certificateCode;

    @Column(name = "certificate_inspector", length = 255)
    private String certificateInspector;

    @Column(name = "certificate_inspection_date")
    private LocalDate certificateInspectionDate;

    @Column(name = "certificate_status_badge", length = 100)
    private String certificateStatusBadge;

    @Column(name = "certificate_summary", columnDefinition = "TEXT")
    private String certificateSummary;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "certificate_findings", columnDefinition = "jsonb")
    private String certificateFindings;

    protected AuctionEntity() {
    }

    /**
     * Constructor 10 tham số tương thích ngược.
     */
    public AuctionEntity(
            UUID id,
            UUID sellerId,
            AuctionStatus status,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            BigDecimal currentPrice,
            UUID highestBidderId,
            Instant startTime,
            Instant endTime,
            int version
    ) {
        this.id = id;
        this.productId = id;
        this.skuId = id;
        this.sellerId = sellerId;
        this.status = status != null ? status : AuctionStatus.SCHEDULED;
        this.startingPrice = startingPrice;
        this.bidIncrement = bidIncrement;
        this.visibility = VisibilityType.PUBLIC;
        this.currentPrice = currentPrice != null ? currentPrice : startingPrice;
        this.highestBidderId = highestBidderId;
        this.bidCount = highestBidderId != null ? 1 : 0;
        this.startTime = startTime;
        this.endTime = endTime;
        this.originalEndTime = endTime;
        this.extensionCount = 0;
        this.maxExtensions = 2;
        this.version = version;
        this.createdAt = startTime != null ? startTime : Instant.now();
        this.updatedAt = this.createdAt;
    }

    /**
     * Full constructor ánh xạ đầy đủ 30 cột của bảng auctions.
     */
    public AuctionEntity(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productNameSnapshot,
            String imageUrlSnapshot,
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
            Integer maxExtensions,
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
            int version,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(
                id, productId, skuId, sellerId, productNameSnapshot, imageUrlSnapshot,
                startingPrice, bidIncrement, visibility, currentPrice, highestBidderId, bidCount,
                startTime, endTime, originalEndTime, extensionCount, maxExtensions, status,
                cancelledAt, cancelledBy, cancelReason, cancelledByAdmin, winnerId, finalPrice,
                settledAt, paymentDeadlineAt, paymentStatus, reservationId, version, createdAt, updatedAt,
                null, null, false, null, false, null
        );
    }

    /**
     * Full constructor ánh xạ 36 cột của bảng auctions.
     */
    public AuctionEntity(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productNameSnapshot,
            String imageUrlSnapshot,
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
            Integer maxExtensions,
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
            int version,
            Instant createdAt,
            Instant updatedAt,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            boolean endedByBuyNow,
            String failReason
    ) {
        this.id = id;
        this.productId = productId != null ? productId : id;
        this.skuId = skuId != null ? skuId : id;
        this.sellerId = sellerId;
        this.productNameSnapshot = productNameSnapshot;
        this.imageUrlSnapshot = imageUrlSnapshot;
        this.startingPrice = startingPrice;
        this.bidIncrement = bidIncrement;
        this.visibility = visibility != null ? visibility : VisibilityType.PUBLIC;
        this.currentPrice = currentPrice != null ? currentPrice : startingPrice;
        this.highestBidderId = highestBidderId;
        this.bidCount = bidCount;
        this.startTime = startTime;
        this.endTime = endTime;
        this.originalEndTime = originalEndTime != null ? originalEndTime : endTime;
        this.extensionCount = extensionCount;
        this.maxExtensions = maxExtensions != null ? maxExtensions : 2;
        this.status = status != null ? status : AuctionStatus.SCHEDULED;
        this.cancelledAt = cancelledAt;
        this.cancelledBy = cancelledBy;
        this.cancelReason = cancelReason;
        this.cancelledByAdmin = cancelledByAdmin;
        this.winnerId = winnerId;
        this.finalPrice = finalPrice;
        this.settledAt = settledAt;
        this.paymentDeadlineAt = paymentDeadlineAt;
        this.paymentStatus = paymentStatus;
        this.reservationId = reservationId;
        this.version = version;
        this.createdAt = createdAt != null ? createdAt : Instant.now();
        this.updatedAt = updatedAt != null ? updatedAt : this.createdAt;
        this.buyNowPrice = buyNowPrice;
        this.reservePrice = reservePrice;
        this.depositRequired = depositRequired;
        this.depositAmount = depositAmount;
        this.endedByBuyNow = endedByBuyNow;
        this.failReason = failReason;
    }

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        if (this.updatedAt == null) {
            this.updatedAt = now;
        }
        if (this.originalEndTime == null) {
            this.originalEndTime = this.endTime;
        }
        if (this.visibility == null) {
            this.visibility = VisibilityType.PUBLIC;
        }
        if (this.status == null) {
            this.status = AuctionStatus.SCHEDULED;
        }
        if (this.slug == null || this.slug.isBlank()) {
            this.slug = AuctionSlugGenerator.toFallbackSlug(this.productNameSnapshot, this.id);
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }

    public UUID getProductId() { return productId; }
    public void setProductId(UUID productId) { this.productId = productId; }

    public UUID getSkuId() { return skuId; }
    public void setSkuId(UUID skuId) { this.skuId = skuId; }

    public UUID getSellerId() { return sellerId; }
    public void setSellerId(UUID sellerId) { this.sellerId = sellerId; }

    public String getProductNameSnapshot() { return productNameSnapshot; }
    public void setProductNameSnapshot(String productNameSnapshot) { this.productNameSnapshot = productNameSnapshot; }

    public String getImageUrlSnapshot() { return imageUrlSnapshot; }
    public void setImageUrlSnapshot(String imageUrlSnapshot) { this.imageUrlSnapshot = imageUrlSnapshot; }

    public BigDecimal getStartingPrice() { return startingPrice; }
    public void setStartingPrice(BigDecimal startingPrice) { this.startingPrice = startingPrice; }

    public BigDecimal getBidIncrement() { return bidIncrement; }
    public void setBidIncrement(BigDecimal bidIncrement) { this.bidIncrement = bidIncrement; }

    public VisibilityType getVisibility() { return visibility; }
    public void setVisibility(VisibilityType visibility) { this.visibility = visibility; }

    public BigDecimal getCurrentPrice() { return currentPrice; }
    public void setCurrentPrice(BigDecimal currentPrice) { this.currentPrice = currentPrice; }

    public UUID getHighestBidderId() { return highestBidderId; }
    public void setHighestBidderId(UUID highestBidderId) { this.highestBidderId = highestBidderId; }

    public int getBidCount() { return bidCount; }
    public void setBidCount(int bidCount) { this.bidCount = bidCount; }

    public Instant getStartTime() { return startTime; }
    public void setStartTime(Instant startTime) { this.startTime = startTime; }

    public Instant getEndTime() { return endTime; }
    public void setEndTime(Instant endTime) { this.endTime = endTime; }

    public Instant getOriginalEndTime() { return originalEndTime; }
    public void setOriginalEndTime(Instant originalEndTime) { this.originalEndTime = originalEndTime; }

    public int getExtensionCount() { return extensionCount; }
    public void setExtensionCount(int extensionCount) { this.extensionCount = extensionCount; }

    public Integer getMaxExtensions() { return maxExtensions; }
    public void setMaxExtensions(Integer maxExtensions) { this.maxExtensions = maxExtensions; }

    public AuctionStatus getStatus() { return status; }
    public void setStatus(AuctionStatus status) { this.status = status; }

    public Instant getCancelledAt() { return cancelledAt; }
    public void setCancelledAt(Instant cancelledAt) { this.cancelledAt = cancelledAt; }

    public UUID getCancelledBy() { return cancelledBy; }
    public void setCancelledBy(UUID cancelledBy) { this.cancelledBy = cancelledBy; }

    public String getCancelReason() { return cancelReason; }
    public void setCancelReason(String cancelReason) { this.cancelReason = cancelReason; }

    public Boolean getCancelledByAdmin() { return cancelledByAdmin; }
    public void setCancelledByAdmin(Boolean cancelledByAdmin) { this.cancelledByAdmin = cancelledByAdmin; }

    public UUID getWinnerId() { return winnerId; }
    public void setWinnerId(UUID winnerId) { this.winnerId = winnerId; }

    public BigDecimal getFinalPrice() { return finalPrice; }
    public void setFinalPrice(BigDecimal finalPrice) { this.finalPrice = finalPrice; }

    public Instant getSettledAt() { return settledAt; }
    public void setSettledAt(Instant settledAt) { this.settledAt = settledAt; }

    public Instant getPaymentDeadlineAt() { return paymentDeadlineAt; }
    public void setPaymentDeadlineAt(Instant paymentDeadlineAt) { this.paymentDeadlineAt = paymentDeadlineAt; }

    public PaymentStatus getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(PaymentStatus paymentStatus) { this.paymentStatus = paymentStatus; }

    public String getReservationId() { return reservationId; }
    public void setReservationId(String reservationId) { this.reservationId = reservationId; }

    public int getVersion() { return version; }
    public void setVersion(int version) { this.version = version; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }

    public BigDecimal getBuyNowPrice() { return buyNowPrice; }
    public void setBuyNowPrice(BigDecimal buyNowPrice) { this.buyNowPrice = buyNowPrice; }

    public BigDecimal getReservePrice() { return reservePrice; }
    public void setReservePrice(BigDecimal reservePrice) { this.reservePrice = reservePrice; }

    public boolean isDepositRequired() { return depositRequired; }
    public void setDepositRequired(boolean depositRequired) { this.depositRequired = depositRequired; }

    public BigDecimal getDepositAmount() { return depositAmount; }
    public void setDepositAmount(BigDecimal depositAmount) { this.depositAmount = depositAmount; }

    public boolean isEndedByBuyNow() { return endedByBuyNow; }
    public void setEndedByBuyNow(boolean endedByBuyNow) { this.endedByBuyNow = endedByBuyNow; }

    public String getFailReason() { return failReason; }
    public void setFailReason(String failReason) { this.failReason = failReason; }

    public String getCertificateCode() { return certificateCode; }
    public void setCertificateCode(String certificateCode) { this.certificateCode = certificateCode; }

    public String getCertificateInspector() { return certificateInspector; }
    public void setCertificateInspector(String certificateInspector) { this.certificateInspector = certificateInspector; }

    public LocalDate getCertificateInspectionDate() { return certificateInspectionDate; }
    public void setCertificateInspectionDate(LocalDate certificateInspectionDate) { this.certificateInspectionDate = certificateInspectionDate; }

    public String getCertificateStatusBadge() { return certificateStatusBadge; }
    public void setCertificateStatusBadge(String certificateStatusBadge) { this.certificateStatusBadge = certificateStatusBadge; }

    public String getCertificateSummary() { return certificateSummary; }
    public void setCertificateSummary(String certificateSummary) { this.certificateSummary = certificateSummary; }

    public String getCertificateFindings() { return certificateFindings; }
    public void setCertificateFindings(String certificateFindings) { this.certificateFindings = certificateFindings; }

    public String getProductDescriptionSnapshot() { return productDescriptionSnapshot; }
    public void setProductDescriptionSnapshot(String productDescriptionSnapshot) { this.productDescriptionSnapshot = productDescriptionSnapshot; }

    public String getProductConditionSnapshot() { return productConditionSnapshot; }
    public void setProductConditionSnapshot(String productConditionSnapshot) { this.productConditionSnapshot = productConditionSnapshot; }

    public String getProductCategorySnapshot() { return productCategorySnapshot; }
    public void setProductCategorySnapshot(String productCategorySnapshot) { this.productCategorySnapshot = productCategorySnapshot; }

    public String getSkuCodeSnapshot() { return skuCodeSnapshot; }
    public void setSkuCodeSnapshot(String skuCodeSnapshot) { this.skuCodeSnapshot = skuCodeSnapshot; }

    public String getVariantNameSnapshot() { return variantNameSnapshot; }
    public void setVariantNameSnapshot(String variantNameSnapshot) { this.variantNameSnapshot = variantNameSnapshot; }

    public String getImageUrlsSnapshot() { return imageUrlsSnapshot; }
    public void setImageUrlsSnapshot(String imageUrlsSnapshot) { this.imageUrlsSnapshot = imageUrlsSnapshot; }

    public String getSellerNameSnapshot() { return sellerNameSnapshot; }
    public void setSellerNameSnapshot(String sellerNameSnapshot) { this.sellerNameSnapshot = sellerNameSnapshot; }

    public String getSellerAvatarUrlSnapshot() { return sellerAvatarUrlSnapshot; }
    public void setSellerAvatarUrlSnapshot(String sellerAvatarUrlSnapshot) { this.sellerAvatarUrlSnapshot = sellerAvatarUrlSnapshot; }

    public UUID getSellerStoreIdSnapshot() { return sellerStoreIdSnapshot; }
    public void setSellerStoreIdSnapshot(UUID sellerStoreIdSnapshot) { this.sellerStoreIdSnapshot = sellerStoreIdSnapshot; }
}
