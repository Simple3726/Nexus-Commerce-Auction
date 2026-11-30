package com.nexus.auction.domain.model;

import com.nexus.auction.domain.event.BidPlaced;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Aggregate root cho Phiên đấu giá (Auction).
 * Chứa toàn bộ luật nghiệp vụ cốt lõi (BR-01, BR-02, BR-05, BR-07, BR-09, BR-10, BR-12, BR-13, BR-14),
 * KHÔNG phụ thuộc Spring/JPA.
 */
public class Auction {

    public static final long DEFAULT_MIN_DURATION_MINUTES = 60L;
    public static final long DEFAULT_MAX_DURATION_HOURS = 168L;
    public static final int DEFAULT_MAX_ACTIVE_AUCTIONS_PER_SELLER = 5;
    public static final Duration ANTI_SNIPING_WINDOW = Duration.ofSeconds(30);
    public static final Duration ANTI_SNIPING_EXTENSION = Duration.ofMinutes(5);
    public static final int DEFAULT_MAX_EXTENSIONS = 2;
    public static final Duration DEFAULT_PAYMENT_DEADLINE = Duration.ofHours(24);

    private final UUID id;
    private String slug;
    private UUID productId;
    private UUID skuId;
    private final UUID sellerId;
    private String productNameSnapshot;
    private String imageUrlSnapshot;
    private String productDescriptionSnapshot;
    private String productConditionSnapshot;
    private String productCategorySnapshot;
    private String skuCodeSnapshot;
    private String variantNameSnapshot;
    private List<String> imageUrlsSnapshot = Collections.emptyList();
    private String sellerNameSnapshot;
    private String sellerAvatarUrlSnapshot;
    private UUID sellerStoreIdSnapshot;
    private BigDecimal startingPrice;
    private BigDecimal bidIncrement;
    private VisibilityType visibility;
    private BigDecimal currentPrice;
    private UUID highestBidderId;
    private int bidCount;
    private Instant startTime;
    private Instant endTime;
    private Instant originalEndTime;
    private int extensionCount;
    private Integer maxExtensions;
    private AuctionStatus status;
    private Instant cancelledAt;
    private UUID cancelledBy;
    private String cancelReason;
    private Boolean cancelledByAdmin;
    private UUID winnerId;
    private BigDecimal finalPrice;
    private Instant settledAt;
    private Instant paymentDeadlineAt;
    private PaymentStatus paymentStatus;
    private String reservationId;
    private int version;
    private Instant createdAt;
    private Instant updatedAt;
    private final Set<UUID> allowedBidderIds = new LinkedHashSet<>();
    private BigDecimal buyNowPrice;
    private BigDecimal reservePrice;
    private boolean depositRequired;
    private BigDecimal depositAmount;
    private boolean endedByBuyNow;
    private String failReason;
    private AuctionCertificate certificate;

    /**
     * Constructor 10 tham số tương thích ngược với các test/code hiện hữu.
     */
    public Auction(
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
        this.id = Objects.requireNonNull(id, "id is required");
        this.sellerId = Objects.requireNonNull(sellerId, "sellerId is required");
        this.productId = id;
        this.skuId = id;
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
        this.maxExtensions = DEFAULT_MAX_EXTENSIONS;
        this.version = version;
        this.createdAt = startTime != null ? startTime : Instant.now();
        this.updatedAt = this.createdAt;
    }

    /**
     * Constructor thuận tiện cho testing hỗ trợ thiết lập tuỳ chọn nâng cao.
     */
    public Auction(
            UUID id,
            UUID sellerId,
            AuctionStatus status,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            BigDecimal currentPrice,
            UUID highestBidderId,
            Instant startTime,
            Instant endTime,
            int version,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            boolean depositRequired,
            BigDecimal depositAmount
    ) {
        this(
                id, id, id, sellerId, "Product Snapshot", "http://image.png",
                startingPrice, bidIncrement, VisibilityType.PUBLIC, currentPrice, highestBidderId,
                highestBidderId != null ? 1 : 0, startTime, endTime, endTime, 0,
                DEFAULT_MAX_EXTENSIONS, status, null, null, null, null, null, null,
                null, null, null, null, version, startTime != null ? startTime : Instant.now(),
                startTime != null ? startTime : Instant.now(), java.util.List.of(),
                buyNowPrice, reservePrice, depositRequired, depositAmount, false, null
        );
    }

    /**
     * Full constructor ánh xạ đầy đủ các thuộc tính của bảng auctions và danh sách allowed_bidders.
     */
    public Auction(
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
            Collection<UUID> allowedBidderIds
    ) {
        this(
                id, productId, skuId, sellerId, productNameSnapshot, imageUrlSnapshot,
                startingPrice, bidIncrement, visibility, currentPrice, highestBidderId, bidCount,
                startTime, endTime, originalEndTime, extensionCount, maxExtensions, status,
                cancelledAt, cancelledBy, cancelReason, cancelledByAdmin, winnerId, finalPrice,
                settledAt, paymentDeadlineAt, paymentStatus, reservationId, version, createdAt, updatedAt,
                allowedBidderIds, null, null, false, null, false, null
        );
    }

    /**
     * Full constructor bao gồm cả các thiết lập nâng cao: buyNowPrice, reservePrice, deposit.
     */
    public Auction(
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
            Collection<UUID> allowedBidderIds,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            boolean endedByBuyNow,
            String failReason
    ) {
        this.id = Objects.requireNonNull(id, "id is required");
        this.productId = productId != null ? productId : id;
        this.skuId = skuId != null ? skuId : id;
        this.sellerId = Objects.requireNonNull(sellerId, "sellerId is required");
        this.productNameSnapshot = productNameSnapshot;
        this.imageUrlSnapshot = imageUrlSnapshot;
        this.startingPrice = startingPrice;
        this.bidIncrement = bidIncrement;
        this.visibility = visibility != null ? visibility : VisibilityType.PUBLIC;
        this.currentPrice = currentPrice != null ? currentPrice : startingPrice;
        this.highestBidderId = highestBidderId;
        this.bidCount = Math.max(0, bidCount);
        this.startTime = startTime;
        this.endTime = endTime;
        this.originalEndTime = originalEndTime != null ? originalEndTime : endTime;
        this.extensionCount = Math.max(0, extensionCount);
        this.maxExtensions = maxExtensions != null ? maxExtensions : DEFAULT_MAX_EXTENSIONS;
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
        if (allowedBidderIds != null) {
            this.allowedBidderIds.addAll(allowedBidderIds);
        }
        this.buyNowPrice = buyNowPrice;
        this.reservePrice = reservePrice;
        this.depositRequired = depositRequired;
        this.depositAmount = depositAmount;
        this.endedByBuyNow = endedByBuyNow;
        this.failReason = failReason;
        this.certificate = null;
    }

    /**
     * Constructor ánh xạ đầy đủ bao gồm chứng chỉ kiểm định (V6) và các thiết lập nâng cao (V5).
     */
    public Auction(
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
            Collection<UUID> allowedBidderIds,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            boolean depositRequired,
            BigDecimal depositAmount,
            boolean endedByBuyNow,
            String failReason,
            AuctionCertificate certificate
    ) {
        this(
                id, productId, skuId, sellerId, productNameSnapshot, imageUrlSnapshot,
                startingPrice, bidIncrement, visibility, currentPrice, highestBidderId, bidCount,
                startTime, endTime, originalEndTime, extensionCount, maxExtensions, status,
                cancelledAt, cancelledBy, cancelReason, cancelledByAdmin, winnerId, finalPrice,
                settledAt, paymentDeadlineAt, paymentStatus, reservationId, version, createdAt, updatedAt,
                allowedBidderIds, buyNowPrice, reservePrice, depositRequired, depositAmount, endedByBuyNow, failReason
        );
        this.certificate = certificate;
    }

    /**
     * Constructor ánh xạ đầy đủ bao gồm chứng chỉ kiểm định (V6).
     */
    public Auction(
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
            Collection<UUID> allowedBidderIds,
            AuctionCertificate certificate
    ) {
        this(
                id,
                productId,
                skuId,
                sellerId,
                productNameSnapshot,
                imageUrlSnapshot,
                startingPrice,
                bidIncrement,
                visibility,
                currentPrice,
                highestBidderId,
                bidCount,
                startTime,
                endTime,
                originalEndTime,
                extensionCount,
                maxExtensions,
                status,
                cancelledAt,
                cancelledBy,
                cancelReason,
                cancelledByAdmin,
                winnerId,
                finalPrice,
                settledAt,
                paymentDeadlineAt,
                paymentStatus,
                reservationId,
                version,
                createdAt,
                updatedAt,
                allowedBidderIds
        );
        this.certificate = certificate;
    }

    /**
     * Factory khởi tạo phiên đấu giá mới kèm kiểm tra BR-01, BR-02 và các tùy chọn nâng cao (Buy Now, Reserve, Deposit).
     */
    public static Auction create(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productNameSnapshot,
            String imageUrlSnapshot,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Integer maxExtensions,
            String reservationId,
            Collection<UUID> allowedBidderIds,
            boolean skuAlreadyHasOpenAuction,
            long currentSellerOpenAuctionCount,
            long minDurationMinutes,
            long maxDurationHours,
            int maxActiveAuctionsPerSeller,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            Boolean depositRequired,
            BigDecimal depositAmount,
            Instant now
    ) {
        validateSkuExclusivity(skuAlreadyHasOpenAuction);
        validateSellerActiveLimit(currentSellerOpenAuctionCount, maxActiveAuctionsPerSeller);
        validatePriceAndDuration(startingPrice, bidIncrement, startTime, endTime, minDurationMinutes, maxDurationHours);
        validateOptionalSettings(startingPrice, buyNowPrice, reservePrice, depositRequired, depositAmount);

        VisibilityType resolvedVisibility = visibility != null ? visibility : VisibilityType.PUBLIC;
        validateVisibilityBidders(resolvedVisibility, allowedBidderIds);

        Instant timestamp = now != null ? now : Instant.now();
        boolean isDepositReq = Boolean.TRUE.equals(depositRequired);
        return new Auction(
                id != null ? id : UUID.randomUUID(),
                Objects.requireNonNull(productId, "productId is required"),
                Objects.requireNonNull(skuId, "skuId is required"),
                Objects.requireNonNull(sellerId, "sellerId is required"),
                productNameSnapshot,
                imageUrlSnapshot,
                startingPrice,
                bidIncrement,
                resolvedVisibility,
                startingPrice,
                null,
                0,
                startTime,
                endTime,
                endTime,
                0,
                maxExtensions != null ? maxExtensions : DEFAULT_MAX_EXTENSIONS,
                AuctionStatus.SCHEDULED,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                reservationId,
                0,
                timestamp,
                timestamp,
                allowedBidderIds,
                buyNowPrice,
                reservePrice,
                isDepositReq,
                isDepositReq ? depositAmount : null,
                false,
                null
        );
    }

    /**
     * Factory khởi tạo phiên đấu giá mới tương thích ngược (không có tùy chọn nâng cao).
     */
    public static Auction create(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            String productNameSnapshot,
            String imageUrlSnapshot,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Integer maxExtensions,
            String reservationId,
            Collection<UUID> allowedBidderIds,
            boolean skuAlreadyHasOpenAuction,
            long currentSellerOpenAuctionCount,
            long minDurationMinutes,
            long maxDurationHours,
            int maxActiveAuctionsPerSeller,
            Instant now
    ) {
        return create(
                id, productId, skuId, sellerId, productNameSnapshot, imageUrlSnapshot,
                startingPrice, bidIncrement, visibility, startTime, endTime, maxExtensions,
                reservationId, allowedBidderIds, skuAlreadyHasOpenAuction, currentSellerOpenAuctionCount,
                minDurationMinutes, maxDurationHours, maxActiveAuctionsPerSeller,
                null, null, false, null, now
        );
    }

    /**
     * Overload khởi tạo với giới hạn SRS mặc định (60 phút .. 168 giờ, tối đa 5 phiên/Seller).
     */
    public static Auction create(
            UUID id,
            UUID productId,
            UUID skuId,
            UUID sellerId,
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            VisibilityType visibility,
            Instant startTime,
            Instant endTime,
            Collection<UUID> allowedBidderIds,
            boolean skuAlreadyHasOpenAuction,
            long currentSellerOpenAuctionCount,
            Instant now
    ) {
        return create(
                id,
                productId,
                skuId,
                sellerId,
                null,
                null,
                startingPrice,
                bidIncrement,
                visibility,
                startTime,
                endTime,
                DEFAULT_MAX_EXTENSIONS,
                null,
                allowedBidderIds,
                skuAlreadyHasOpenAuction,
                currentSellerOpenAuctionCount,
                DEFAULT_MIN_DURATION_MINUTES,
                DEFAULT_MAX_DURATION_HOURS,
                DEFAULT_MAX_ACTIVE_AUCTIONS_PER_SELLER,
                now
        );
    }

    /**
     * BR-01 (SRS 3.5.1.1): Độc quyền SKU đang mở (SCHEDULED hoặc ACTIVE).
     */
    public static void validateSkuExclusivity(boolean skuAlreadyHasOpenAuction) {
        if (skuAlreadyHasOpenAuction) {
            throw new BusinessException(AuctionErrorCode.SKU_ALREADY_IN_OPEN_AUCTION);
        }
    }

    /**
     * BR-02 (SRS 3.5.1): Kiểm tra giới hạn số lượng phiên đang mở của Seller.
     */
    public static void validateSellerActiveLimit(long currentOpenCount, int maxAllowed) {
        if (currentOpenCount >= maxAllowed) {
            throw new BusinessException(
                    AuctionErrorCode.SELLER_MAX_ACTIVE_AUCTIONS_EXCEEDED,
                    "Seller chỉ được mở tối đa " + maxAllowed + " phiên đấu giá cùng lúc"
            );
        }
    }

    /**
     * BR-02 (SRS 3.5.1): Kiểm tra cấu hình giá và thời lượng phiên [minDurationMinutes .. maxDurationHours].
     */
    public static void validatePriceAndDuration(
            BigDecimal startingPrice,
            BigDecimal bidIncrement,
            Instant startTime,
            Instant endTime,
            long minDurationMinutes,
            long maxDurationHours
    ) {
        if (startingPrice == null || startingPrice.compareTo(BigDecimal.ZERO) < 0
                || bidIncrement == null || bidIncrement.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_PRICE_CONFIG);
        }
        if (startTime == null || endTime == null || !endTime.isAfter(startTime)) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_DURATION,
                    "Thời gian kết thúc phải lớn hơn thời gian bắt đầu");
        }
        Duration duration = Duration.between(startTime, endTime);
        Duration minDuration = Duration.ofMinutes(Math.max(1L, minDurationMinutes));
        Duration maxDuration = Duration.ofHours(maxDurationHours);
        if (duration.compareTo(minDuration) < 0 || duration.compareTo(maxDuration) > 0) {
            throw new BusinessException(
                    AuctionErrorCode.INVALID_AUCTION_DURATION,
                    String.format("Thời lượng phiên đấu giá phải từ %d phút đến %d giờ", minDurationMinutes, maxDurationHours)
            );
        }
    }

    private static void validateVisibilityBidders(VisibilityType visibility, Collection<UUID> allowedBidderIds) {
        if (visibility == VisibilityType.RESTRICTED && (allowedBidderIds == null || allowedBidderIds.isEmpty())) {
            throw new BusinessException(AuctionErrorCode.RESTRICTED_AUCTION_REQUIRES_BIDDERS);
        }
    }

    public static final BigDecimal MANDATORY_DEPOSIT_RATE = new BigDecimal("0.10");

    public static BigDecimal calculateMandatoryDeposit(BigDecimal startingPrice) {
        if (startingPrice == null || startingPrice.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_PRICE_CONFIG,
                    "Giá khởi điểm phải lớn hơn 0 để áp dụng đặt cọc 10%");
        }
        BigDecimal tenPercent = startingPrice.multiply(MANDATORY_DEPOSIT_RATE)
                .setScale(0, java.math.RoundingMode.HALF_UP);
        return tenPercent.compareTo(BigDecimal.ONE) < 0 ? BigDecimal.ONE : tenPercent;
    }

    /**
     * Kiểm tra tính hợp lệ của các cấu hình tùy chọn: Buy Now, Reserve Price, Deposit.
     * Quy tắc Q1: Buy now > starting price và >= reserve price (nếu có).
     * Quy tắc Q2: Tiền cọc do seller chốt là số tiền cố định, > 0 và < 50% giá khởi điểm / giá trị sản phẩm.
     */
    public static void validateOptionalSettings(
            BigDecimal startingPrice,
            BigDecimal buyNowPrice,
            BigDecimal reservePrice,
            Boolean depositRequired,
            BigDecimal depositAmount
    ) {
        if (buyNowPrice != null) {
            if (startingPrice != null && buyNowPrice.compareTo(startingPrice) <= 0) {
                throw new BusinessException(AuctionErrorCode.INVALID_BUY_NOW_PRICE, "Giá mua ngay phải lớn hơn giá khởi điểm");
            }
            if (reservePrice != null && buyNowPrice.compareTo(reservePrice) < 0) {
                throw new BusinessException(AuctionErrorCode.INVALID_BUY_NOW_PRICE, "Giá mua ngay không được nhỏ hơn giá sàn");
            }
        }
        if (reservePrice != null && startingPrice != null && reservePrice.compareTo(startingPrice) < 0) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_PRICE_CONFIG, "Giá sàn phải lớn hơn hoặc bằng giá khởi điểm");
        }
        if (Boolean.TRUE.equals(depositRequired)) {
            if (depositAmount == null || depositAmount.compareTo(BigDecimal.ZERO) <= 0) {
                throw new BusinessException(AuctionErrorCode.INVALID_DEPOSIT_CONFIG, "Tiền cọc cố định phải lớn hơn 0");
            }
            if (startingPrice != null) {
                BigDecimal maxDeposit = startingPrice.multiply(BigDecimal.valueOf(0.5));
                if (depositAmount.compareTo(maxDeposit) >= 0) {
                    throw new BusinessException(AuctionErrorCode.INVALID_DEPOSIT_CONFIG, "Tiền cọc cố định phải nhỏ hơn 50% giá trị sản phẩm/khởi điểm");
                }
            }
        }
    }

    /**
     * BR-05 (UC-AUC-05): Khóa cấu hình khi phiên đã mở kèm hỗ trợ các thiết lập tùy chọn.
     */
    public void configure(
            BigDecimal newStartingPrice,
            BigDecimal newBidIncrement,
            Instant newStartTime,
            Instant newEndTime,
            VisibilityType newVisibility,
            Collection<UUID> newAllowedBidderIds,
            BigDecimal newBuyNowPrice,
            BigDecimal newReservePrice,
            Boolean newDepositRequired,
            BigDecimal newDepositAmount,
            long minDurationMinutes,
            long maxDurationHours,
            Instant now
    ) {
        if (this.status != AuctionStatus.SCHEDULED || this.bidCount > 0) {
            throw new BusinessException(AuctionErrorCode.AUCTION_CONFIGURATION_LOCKED);
        }

        BigDecimal resolvedStartPrice = newStartingPrice != null ? newStartingPrice : this.startingPrice;
        BigDecimal resolvedIncrement = newBidIncrement != null ? newBidIncrement : this.bidIncrement;
        Instant resolvedStart = newStartTime != null ? newStartTime : this.startTime;
        Instant resolvedEnd = newEndTime != null ? newEndTime : this.endTime;
        VisibilityType resolvedVisibility = newVisibility != null ? newVisibility : this.visibility;

        validatePriceAndDuration(
                resolvedStartPrice,
                resolvedIncrement,
                resolvedStart,
                resolvedEnd,
                minDurationMinutes,
                maxDurationHours
        );

        BigDecimal effectiveBuyNow = newBuyNowPrice != null ? newBuyNowPrice : this.buyNowPrice;
        BigDecimal effectiveReserve = newReservePrice != null ? newReservePrice : this.reservePrice;
        Boolean effectiveDepositReq = newDepositRequired != null ? newDepositRequired : this.depositRequired;
        BigDecimal effectiveDepositAmt = newDepositAmount != null ? newDepositAmount : this.depositAmount;

        validateOptionalSettings(resolvedStartPrice, effectiveBuyNow, effectiveReserve, effectiveDepositReq, effectiveDepositAmt);

        Collection<UUID> effectiveBidders = newAllowedBidderIds != null ? newAllowedBidderIds : this.allowedBidderIds;
        validateVisibilityBidders(resolvedVisibility, effectiveBidders);

        this.startingPrice = resolvedStartPrice;
        this.currentPrice = resolvedStartPrice;
        this.bidIncrement = resolvedIncrement;
        this.startTime = resolvedStart;
        this.endTime = resolvedEnd;
        this.originalEndTime = resolvedEnd;
        this.visibility = resolvedVisibility;
        this.buyNowPrice = effectiveBuyNow;
        this.reservePrice = effectiveReserve;
        this.depositRequired = Boolean.TRUE.equals(effectiveDepositReq);
        this.depositAmount = this.depositRequired ? effectiveDepositAmt : null;

        this.allowedBidderIds.clear();
        if (resolvedVisibility == VisibilityType.RESTRICTED && effectiveBidders != null) {
            this.allowedBidderIds.addAll(effectiveBidders);
        }
        this.updatedAt = now != null ? now : Instant.now();
    }

    /**
     * Overload configure tương thích ngược.
     */
    public void configure(
            BigDecimal newStartingPrice,
            BigDecimal newBidIncrement,
            Instant newStartTime,
            Instant newEndTime,
            VisibilityType newVisibility,
            Collection<UUID> newAllowedBidderIds,
            long minDurationMinutes,
            long maxDurationHours,
            Instant now
    ) {
        configure(
                newStartingPrice,
                newBidIncrement,
                newStartTime,
                newEndTime,
                newVisibility,
                newAllowedBidderIds,
                this.buyNowPrice,
                this.reservePrice,
                this.depositRequired,
                this.depositAmount,
                minDurationMinutes,
                maxDurationHours,
                now
        );
    }

    /**
     * Overload configure dùng giới hạn SRS mặc định (60 phút .. 168 giờ).
     */
    public void configure(
            BigDecimal newStartingPrice,
            BigDecimal newBidIncrement,
            Instant newStartTime,
            Instant newEndTime,
            VisibilityType newVisibility,
            Collection<UUID> newAllowedBidderIds,
            Instant now
    ) {
        configure(
                newStartingPrice,
                newBidIncrement,
                newStartTime,
                newEndTime,
                newVisibility,
                newAllowedBidderIds,
                DEFAULT_MIN_DURATION_MINUTES,
                DEFAULT_MAX_DURATION_HOURS,
                now
        );
    }

    /**
     * BR-09: Tính mức giá tối thiểu hợp lệ cho lượt đặt giá tiếp theo.
     * Lượt đầu >= starting_price; lượt sau >= current_price + bid_increment.
     */
    public BigDecimal minimumNextBid() {
        return highestBidderId == null ? startingPrice : currentPrice.add(bidIncrement);
    }

    /**
     * Domain-owned Buy Now availability check:
     * Buy Now is available only when the auction is ACTIVE, has not ended by Buy Now,
     * has a positive buyNowPrice strictly greater than the current authoritative price,
     * and satisfies reservePrice (if configured).
     */
    public boolean isBuyNowAvailable() {
        if (this.buyNowPrice == null
                || this.buyNowPrice.compareTo(BigDecimal.ZERO) <= 0
                || this.status != AuctionStatus.ACTIVE
                || this.endedByBuyNow) {
            return false;
        }
        BigDecimal authoritativePrice = this.currentPrice != null ? this.currentPrice : this.startingPrice;
        if (authoritativePrice != null && this.buyNowPrice.compareTo(authoritativePrice) <= 0) {
            return false;
        }
        if (this.reservePrice != null && this.buyNowPrice.compareTo(this.reservePrice) < 0) {
            return false;
        }
        return true;
    }

    /**
     * Domain-owned Buy Now trigger check for a requested bid amount.
     */
    public boolean isBuyNowTriggered(BigDecimal requestedAmount) {
        return requestedAmount != null
                && isBuyNowAvailable()
                && requestedAmount.compareTo(this.buyNowPrice) >= 0;
    }

    /**
     * BR-09 & BR-10: Luật đặt giá (SRS 3.5.2) với Anti-Sniping mặc định bật (true).
     */
    public BidPlaced placeBid(UUID bidderId, BigDecimal amount, Instant now) {
        return placeBid(bidderId, amount, now, true);
    }

    /**
     * BR-09 & BR-10: Luật đặt giá (SRS 3.5.2) kèm cơ chế Anti-Sniping nguyên tử.
     * Khi antiSnipingEnabled = true, đặt giá trong 30 giây cuối và extensionCount < maxExtensions (mặc định 2)
     * sẽ cộng thêm 5 phút vào endTime.
     */
    public BidPlaced placeBid(UUID bidderId, BigDecimal amount, Instant now, boolean antiSnipingEnabled) {
        Objects.requireNonNull(bidderId, "bidderId is required");
        Objects.requireNonNull(now, "now is required");

        if (status != AuctionStatus.ACTIVE || now.isBefore(startTime) || !now.isBefore(endTime)) {
            throw new BusinessException(AuctionErrorCode.AUCTION_NOT_ACTIVE);
        }
        if (bidderId.equals(sellerId)) {
            throw new BusinessException(AuctionErrorCode.SELLER_CANNOT_BID);
        }

        boolean reachedBuyNow = isBuyNowTriggered(amount);
        if (!reachedBuyNow && (amount == null || amount.compareTo(minimumNextBid()) < 0)) {
            throw new BusinessException(
                    AuctionErrorCode.BID_TOO_LOW,
                    "Giá tối thiểu hợp lệ: " + minimumNextBid().toPlainString()
            );
        }

        UUID previous = this.highestBidderId;
        BigDecimal effectiveAmount = reachedBuyNow ? this.buyNowPrice : amount;

        this.currentPrice = effectiveAmount;
        this.highestBidderId = bidderId;
        this.bidCount++;

        boolean extended = false;
        int effectiveMaxExt = this.maxExtensions != null ? this.maxExtensions : DEFAULT_MAX_EXTENSIONS;
        if (!reachedBuyNow && antiSnipingEnabled && effectiveMaxExt > 0 && this.extensionCount < effectiveMaxExt) {
            Duration remaining = Duration.between(now, this.endTime);
            if (!remaining.isNegative() && remaining.compareTo(ANTI_SNIPING_WINDOW) <= 0) {
                this.endTime = this.endTime.plus(ANTI_SNIPING_EXTENSION);
                this.extensionCount++;
                extended = true;
            }
        }

        this.updatedAt = now;
        return new BidPlaced(id, bidderId, previous, effectiveAmount, now, extended, this.endTime, this.extensionCount, this.productNameSnapshot);
    }

    /**
     * Kích hoạt phiên đấu giá từ SCHEDULED sang ACTIVE.
     */
    public void activate(Instant now) {
        if (this.status != AuctionStatus.SCHEDULED) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_STATE_TRANSITION,
                    "Chỉ có thể kích hoạt phiên đang ở trạng thái SCHEDULED");
        }
        this.status = AuctionStatus.ACTIVE;
        this.updatedAt = now != null ? now : Instant.now();
    }

    /**
     * BR-12 & E6: Seller hủy phiên đấu giá (chỉ hợp lệ khi bid_count == 0).
     */
    public void cancelBySeller(UUID actorSellerId, String reason, Instant now) {
        if (!Objects.equals(this.sellerId, actorSellerId)) {
            throw new BusinessException(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP, "Không phải chủ sở hữu phiên đấu giá");
        }
        cancel(actorSellerId, reason, false, now);
    }

    /**
     * BR-12 & E7: Admin Force-Cancel phiên đấu giá (chặn khi đã COMPLETED).
     */
    public void forceCancelByAdmin(UUID adminId, String reason, Instant now) {
        cancel(adminId, reason, true, now);
    }

    /**
     * BR-12: Hủy phiên & ghi đầy đủ 4 cột Audit (cancelled_by, cancelled_at, cancel_reason, cancelled_by_admin).
     */
    public void cancel(UUID cancelledByUserId, String reason, boolean byAdmin, Instant now) {
        Objects.requireNonNull(cancelledByUserId, "cancelledByUserId is required");
        if (reason == null || reason.isBlank()) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_STATE_TRANSITION,
                    "Lý do hủy phiên không được để trống");
        }

        if (byAdmin) {
            if (this.status == AuctionStatus.COMPLETED) {
                throw new BusinessException(AuctionErrorCode.CANNOT_FORCE_CANCEL_COMPLETED_AUCTION);
            }
            if (this.status != AuctionStatus.SCHEDULED
                    && this.status != AuctionStatus.ACTIVE
                    && this.status != AuctionStatus.SETTLED) {
                throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_STATE_TRANSITION,
                        "Admin chỉ có thể force-cancel phiên ở trạng thái SCHEDULED, ACTIVE hoặc SETTLED");
            }
        } else {
            if (this.status != AuctionStatus.SCHEDULED && this.status != AuctionStatus.ACTIVE) {
                throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_STATE_TRANSITION,
                        "Seller chỉ có thể hủy phiên ở trạng thái SCHEDULED hoặc ACTIVE");
            }
            if (this.bidCount > 0 || this.highestBidderId != null) {
                throw new BusinessException(AuctionErrorCode.CANNOT_CANCEL_AUCTION_WITH_BIDS);
            }
        }

        Instant timestamp = now != null ? now : Instant.now();
        this.status = AuctionStatus.CANCELLED;
        this.cancelledAt = timestamp;
        this.cancelledBy = cancelledByUserId;
        this.cancelReason = reason.trim();
        this.cancelledByAdmin = byAdmin;
        if (this.paymentStatus == PaymentStatus.PENDING) {
            this.paymentStatus = PaymentStatus.CANCELLED;
        }
        this.updatedAt = timestamp;
    }

    /**
     * Chốt bán ngay cho người đặt giá >= buy_now_price.
     * Phiên chuyển ngay sang SETTLED, không kích hoạt anti-sniping.
     */
    public void settleByBuyNow(UUID winnerId, Instant now) {
        settleByBuyNow(winnerId, now, DEFAULT_PAYMENT_DEADLINE);
    }

    public void settleByBuyNow(UUID winnerId, Instant now, Duration paymentDeadlineWindow) {
        Objects.requireNonNull(now, "now is required");
        Objects.requireNonNull(winnerId, "winnerId is required");
        if (this.status != AuctionStatus.ACTIVE) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_STATE_TRANSITION,
                    "Chỉ có thể chốt mua ngay khi phiên đang ở trạng thái ACTIVE");
        }
        Duration window = paymentDeadlineWindow != null ? paymentDeadlineWindow : DEFAULT_PAYMENT_DEADLINE;
        this.status = AuctionStatus.SETTLED;
        this.winnerId = winnerId;
        this.highestBidderId = winnerId;
        this.finalPrice = this.buyNowPrice != null ? this.buyNowPrice : this.currentPrice;
        this.currentPrice = this.finalPrice;
        this.endedByBuyNow = true;
        this.settledAt = now;
        this.paymentDeadlineAt = now.plus(window);
        this.paymentStatus = PaymentStatus.PENDING;
        this.updatedAt = now;
    }

    /**
     * BR-13: Quyết toán phiên đấu giá khi hết giờ (end_time <= now).
     * Nếu có người thắng và đạt giá sàn (Reserve Price nếu có) -> SETTLED + hạn thanh toán 24h;
     * Nếu không có ai đặt giá hoặc không đạt giá sàn -> FAILED (kèm fail_reason).
     */
    public void settle(Instant now) {
        settle(now, DEFAULT_PAYMENT_DEADLINE);
    }

    public void settle(Instant now, Duration paymentDeadlineWindow) {
        Objects.requireNonNull(now, "now is required");
        if (this.status != AuctionStatus.ACTIVE || now.isBefore(this.endTime)) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_STATE_TRANSITION,
                    "Phiên đấu giá chưa đủ điều kiện chốt phiên");
        }

        Duration window = paymentDeadlineWindow != null ? paymentDeadlineWindow : DEFAULT_PAYMENT_DEADLINE;
        if (this.highestBidderId != null && this.bidCount > 0) {
            if (this.reservePrice != null && this.currentPrice.compareTo(this.reservePrice) < 0) {
                this.status = AuctionStatus.FAILED;
                this.failReason = "RESERVE_NOT_MET";
                this.settledAt = now;
            } else {
                this.status = AuctionStatus.SETTLED;
                this.winnerId = this.highestBidderId;
                this.finalPrice = this.currentPrice;
                this.settledAt = now;
                this.paymentDeadlineAt = now.plus(window);
                this.paymentStatus = PaymentStatus.PENDING;
            }
        } else {
            this.status = AuctionStatus.FAILED;
            this.failReason = "NO_BIDS";
            this.settledAt = now;
        }
        this.updatedAt = now;
    }

    /**
     * Chuyển phiên từ SETTLED sang COMPLETED khi nhận sự kiện order.paid.v1.
     */
    public void markCompleted(Instant now) {
        if (this.status != AuctionStatus.SETTLED) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_STATE_TRANSITION,
                    "Chỉ có thể hoàn tất phiên đang ở trạng thái SETTLED");
        }
        this.status = AuctionStatus.COMPLETED;
        this.paymentStatus = PaymentStatus.PAID;
        this.updatedAt = now != null ? now : Instant.now();
    }

    /**
     * BR-14: Quá hạn 24h hoặc Winner hủy đơn -> chuyển thẳng sang UNPAID (không đôn người về nhì).
     */
    public void markUnpaid(Instant now) {
        if (this.status != AuctionStatus.SETTLED) {
            throw new BusinessException(AuctionErrorCode.INVALID_AUCTION_STATE_TRANSITION,
                    "Chỉ có thể chuyển sang UNPAID từ trạng thái SETTLED");
        }
        this.status = AuctionStatus.UNPAID;
        this.paymentStatus = PaymentStatus.TIMEOUT;
        this.updatedAt = now != null ? now : Instant.now();
    }

    /**
     * BR-07: Kiểm tra quyền truy cập phiên RESTRICTED (Deep Visibility).
     */
    public boolean canAccess(UUID viewerId, boolean isAdmin) {
        if (this.visibility != VisibilityType.RESTRICTED) {
            return true;
        }
        if (isAdmin) {
            return true;
        }
        return viewerId != null && (viewerId.equals(this.sellerId) || this.allowedBidderIds.contains(viewerId));
    }

    public UUID getId() { return id; }
    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }
    public UUID getProductId() { return productId; }
    public UUID getSkuId() { return skuId; }
    public UUID getSellerId() { return sellerId; }
    public String getProductNameSnapshot() { return productNameSnapshot; }
    public String getImageUrlSnapshot() { return imageUrlSnapshot; }
    public BigDecimal getStartingPrice() { return startingPrice; }
    public BigDecimal getBidIncrement() { return bidIncrement; }
    public VisibilityType getVisibility() { return visibility; }
    public BigDecimal getCurrentPrice() { return currentPrice; }
    public UUID getHighestBidderId() { return highestBidderId; }
    public int getBidCount() { return bidCount; }
    public Instant getStartTime() { return startTime; }
    public Instant getEndTime() { return endTime; }
    public Instant getOriginalEndTime() { return originalEndTime; }
    public int getExtensionCount() { return extensionCount; }
    public Integer getMaxExtensions() { return maxExtensions; }
    public AuctionStatus getStatus() { return status; }
    public Instant getCancelledAt() { return cancelledAt; }
    public UUID getCancelledBy() { return cancelledBy; }
    public String getCancelReason() { return cancelReason; }
    public Boolean getCancelledByAdmin() { return cancelledByAdmin; }
    public UUID getWinnerId() { return winnerId; }
    public BigDecimal getFinalPrice() { return finalPrice; }
    public Instant getSettledAt() { return settledAt; }
    public Instant getPaymentDeadlineAt() { return paymentDeadlineAt; }
    public PaymentStatus getPaymentStatus() { return paymentStatus; }
    public String getReservationId() { return reservationId; }
    public int getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Set<UUID> getAllowedBidderIds() { return Collections.unmodifiableSet(allowedBidderIds); }
    public BigDecimal getBuyNowPrice() { return buyNowPrice; }
    public BigDecimal getReservePrice() { return reservePrice; }
    public boolean isDepositRequired() { return depositRequired; }
    public BigDecimal getDepositAmount() { return depositAmount; }
    public boolean isEndedByBuyNow() { return endedByBuyNow; }
    public String getFailReason() { return failReason; }

    public void setBuyNowPrice(BigDecimal buyNowPrice) { this.buyNowPrice = buyNowPrice; }
    public void setReservePrice(BigDecimal reservePrice) { this.reservePrice = reservePrice; }
    public void setDepositRequired(boolean depositRequired) { this.depositRequired = depositRequired; }
    public void setDepositAmount(BigDecimal depositAmount) { this.depositAmount = depositAmount; }
    public void setEndedByBuyNow(boolean endedByBuyNow) { this.endedByBuyNow = endedByBuyNow; }
    public void setFailReason(String failReason) { this.failReason = failReason; }
    public AuctionCertificate getCertificate() { return certificate; }

    public void setProductNameSnapshot(String productNameSnapshot) { this.productNameSnapshot = productNameSnapshot; }
    public void setImageUrlSnapshot(String imageUrlSnapshot) { this.imageUrlSnapshot = imageUrlSnapshot; }
    public String getProductDescriptionSnapshot() { return productDescriptionSnapshot; }
    public String getProductConditionSnapshot() { return productConditionSnapshot; }
    public String getProductCategorySnapshot() { return productCategorySnapshot; }
    public String getSkuCodeSnapshot() { return skuCodeSnapshot; }
    public String getVariantNameSnapshot() { return variantNameSnapshot; }
    public List<String> getImageUrlsSnapshot() { return imageUrlsSnapshot; }
    public String getSellerNameSnapshot() { return sellerNameSnapshot; }
    public String getSellerAvatarUrlSnapshot() { return sellerAvatarUrlSnapshot; }
    public UUID getSellerStoreIdSnapshot() { return sellerStoreIdSnapshot; }

    public void applyProductSellerSnapshot(
            String productDescriptionSnapshot,
            String productConditionSnapshot,
            String productCategorySnapshot,
            String skuCodeSnapshot,
            String variantNameSnapshot,
            List<String> imageUrlsSnapshot,
            String sellerNameSnapshot,
            String sellerAvatarUrlSnapshot,
            UUID sellerStoreIdSnapshot
    ) {
        this.productDescriptionSnapshot = productDescriptionSnapshot;
        this.productConditionSnapshot = productConditionSnapshot;
        this.productCategorySnapshot = productCategorySnapshot;
        this.skuCodeSnapshot = skuCodeSnapshot;
        this.variantNameSnapshot = variantNameSnapshot;
        if (imageUrlsSnapshot != null && !imageUrlsSnapshot.isEmpty()) {
            this.imageUrlsSnapshot = imageUrlsSnapshot.stream()
                    .filter(Objects::nonNull)
                    .map(String::trim)
                    .filter(s -> !s.isBlank())
                    .distinct()
                    .toList();
        } else if (this.imageUrlSnapshot != null && !this.imageUrlSnapshot.isBlank()) {
            this.imageUrlsSnapshot = List.of(this.imageUrlSnapshot.trim());
        } else {
            this.imageUrlsSnapshot = Collections.emptyList();
        }
        this.sellerNameSnapshot = sellerNameSnapshot;
        this.sellerAvatarUrlSnapshot = sellerAvatarUrlSnapshot;
        this.sellerStoreIdSnapshot = sellerStoreIdSnapshot;
    }

    public void setReservationId(String reservationId) { this.reservationId = reservationId; }
    public void setCertificate(AuctionCertificate certificate) { this.certificate = certificate; }
    public void setAllowedBidderIds(Collection<UUID> bidderIds) {
        this.allowedBidderIds.clear();
        if (bidderIds != null) {
            this.allowedBidderIds.addAll(bidderIds);
        }
    }
}
