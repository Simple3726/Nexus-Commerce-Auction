package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.response.*;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.repository.OrderAnalyticsRepository;
import com.nexus.commerce.domain.repository.OrderAnalyticsRepository.AdminOrderSummaryRow;
import com.nexus.commerce.domain.repository.OrderAnalyticsRepository.CategoryRevenueRow;
import com.nexus.commerce.domain.repository.OrderAnalyticsRepository.SellerOrderItemRow;
import com.nexus.commerce.domain.repository.OrderRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@Slf4j
@Transactional(readOnly = true)
public class OrderAnalyticsApplicationService {

    public static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    /**
     * Trạng thái bị loại khỏi doanh thu/GMV: loại CANCELLED, REFUNDED và PENDING_PAYMENT.
     */
    public static final Set<String> REVENUE_EXCLUDED_STATUSES = Set.of(
            OrderStatus.CANCELLED.name(),
            OrderStatus.REFUNDED.name(),
            OrderStatus.PENDING_PAYMENT.name()
    );

    /**
     * Trạng thái đơn hàng đang giữ tiền ký quỹ (Escrow Locked):
     * Chỉ bao gồm các đơn đã thanh toán / đang xử lý vận chuyển trước khi giải ngân (DELIVERED),
     * hoàn tiền (REFUNDED) hoặc hủy (CANCELLED).
     */
    public static final Set<String> ESCROW_STATUSES = Set.of(
            OrderStatus.PAID.name(),
            OrderStatus.CONFIRMED.name(),
            OrderStatus.PROCESSING.name(),
            OrderStatus.SHIPPED.name()
    );

    private static final Set<String> ACTIVE_PENDING_STATUSES = Set.of(
            OrderStatus.PENDING_PAYMENT.name(),
            OrderStatus.PAID.name(),
            OrderStatus.CONFIRMED.name(),
            OrderStatus.PROCESSING.name(),
            OrderStatus.SHIPPED.name()
    );

    private static final DateTimeFormatter DAY_MONTH_FMT = DateTimeFormatter.ofPattern("dd/MM");
    private static final String DEFAULT_CATEGORY_NAME = "Khác";
    private static final int TOP_SELLERS_LIMIT = 5;
    private static final int RECENT_ORDERS_LIMIT = 10;

    private final OrderAnalyticsRepository analyticsRepository;
    private final OrderRepository orderRepository;
    private final OrderApplicationService orderApplicationService;
    private final Clock clock;

    @Autowired(required = false)
    private CatalogClientPort catalogClientPort;

    @Autowired
    public OrderAnalyticsApplicationService(
            OrderAnalyticsRepository analyticsRepository,
            OrderRepository orderRepository,
            OrderApplicationService orderApplicationService
    ) {
        this(analyticsRepository, orderRepository, orderApplicationService, Clock.system(BUSINESS_ZONE));
    }

    public OrderAnalyticsApplicationService(
            OrderAnalyticsRepository analyticsRepository,
            OrderRepository orderRepository,
            OrderApplicationService orderApplicationService,
            Clock clock
    ) {
        this.analyticsRepository = analyticsRepository;
        this.orderRepository = orderRepository;
        this.orderApplicationService = orderApplicationService;
        this.clock = clock != null ? clock : Clock.system(BUSINESS_ZONE);
    }

    public SellerOrderAnalyticsResponse getSellerAnalytics(UUID sellerId, AnalyticsTimeframe timeframe) {
        AnalyticsTimeframe effectiveTimeframe = timeframe != null ? timeframe : AnalyticsTimeframe.SEVEN_DAYS;
        LocalDate today = LocalDate.now(clock.withZone(BUSINESS_ZONE));

        return effectiveTimeframe.isGroupByMonth()
                ? buildMonthlySellerAnalytics(sellerId, effectiveTimeframe, today)
                : buildDailySellerAnalytics(sellerId, effectiveTimeframe, today);
    }

    @Transactional
    public AdminOrderAnalyticsResponse getAdminAnalytics() {
        resolveMissingCategoriesBestEffort();

        AdminOrderSummaryRow summary = analyticsRepository.summarizeAdminOrders(
                REVENUE_EXCLUDED_STATUSES, ESCROW_STATUSES
        );

        double completionRate = summary.paidBaseOrders() == 0
                ? 0.0
                : round2((summary.completedOrders() * 100.0) / summary.paidBaseOrders());

        BigDecimal averageOrderValue = summary.totalOrders() > 0
                ? summary.totalGmv().divide(BigDecimal.valueOf(summary.totalOrders()), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        List<OrderResponse> recentOrders = orderRepository.findRecentOrders(RECENT_ORDERS_LIMIT).stream()
                .map(orderApplicationService::toOrderResponse)
                .toList();

        List<TopSellerDto> topSellers = analyticsRepository.findTopSellers(
                REVENUE_EXCLUDED_STATUSES, TOP_SELLERS_LIMIT
        );

        List<CategoryRevenueDto> revenueByCategory = aggregateCategories(
                analyticsRepository.findRevenueByCategory(REVENUE_EXCLUDED_STATUSES)
        );

        return new AdminOrderAnalyticsResponse(
                summary.totalGmv(),
                summary.directSalesGmv(),
                summary.auctionGmv(),
                summary.escrowLocked(),
                summary.escrowLockedCount(),
                summary.totalOrders(),
                summary.completedOrders(),
                completionRate,
                averageOrderValue,
                recentOrders,
                topSellers,
                revenueByCategory
        );
    }

    private void resolveMissingCategoriesBestEffort() {
        if (catalogClientPort == null) {
            return;
        }
        try {
            backfillMissingCategories();
        } catch (Exception ex) {
            log.warn("Best-effort category resolution during admin analytics read failed: {}", ex.getMessage());
        }
    }

    @Transactional
    public int backfillMissingCategories() {
        if (catalogClientPort == null) {
            return 0;
        }
        List<UUID> productIds = analyticsRepository.findDistinctProductIdsWithMissingCategory();
        if (productIds == null || productIds.isEmpty()) {
            return 0;
        }
        int updated = 0;
        Map<UUID, com.nexus.commerce.application.port.out.CatalogCategorySnapshot> batchSnapshots = Map.of();
        try {
            Map<UUID, com.nexus.commerce.application.port.out.CatalogCategorySnapshot> fetched =
                    catalogClientPort.getProductCategories(productIds);
            if (fetched != null) {
                batchSnapshots = fetched;
            }
        } catch (Exception ex) {
            log.debug("Batch category lookup failed during backfill, falling back per product: {}", ex.getMessage());
        }

        for (UUID productId : productIds) {
            if (productId == null) {
                continue;
            }
            try {
                var snapshot = batchSnapshots.get(productId);
                if (snapshot == null) {
                    snapshot = catalogClientPort.getProductCategory(productId).orElse(null);
                }
                if (snapshot != null && snapshot.categoryId() != null) {
                    updated += analyticsRepository.backfillCategoryByProductId(
                            productId, snapshot.categoryId(), snapshot.categoryName()
                    );
                }
            } catch (Exception ex) {
                log.warn("Failed to backfill category for product {}: {}", productId, ex.getMessage());
            }
        }
        return updated;
    }

    private SellerOrderAnalyticsResponse buildDailySellerAnalytics(
            UUID sellerId,
            AnalyticsTimeframe timeframe,
            LocalDate today
    ) {
        int days = timeframe.getDays();
        LocalDate currentStart = today.minusDays(days - 1L);
        LocalDate prevStart = currentStart.minusDays(days);
        LocalDate endExclusive = today.plusDays(1L);

        Instant prevFromInstant = prevStart.atStartOfDay(BUSINESS_ZONE).toInstant();
        Instant currentFromInstant = currentStart.atStartOfDay(BUSINESS_ZONE).toInstant();
        Instant toInstant = endExclusive.atStartOfDay(BUSINESS_ZONE).toInstant();

        List<SellerOrderItemRow> rows = analyticsRepository.findSellerAnalyticsRows(
                sellerId, prevFromInstant, toInstant
        );

        Map<LocalDate, BucketAccumulator> buckets = new HashMap<>();
        SellerMetrics currentMetrics = new SellerMetrics();
        BigDecimal previousPeriodTotal = BigDecimal.ZERO;

        for (SellerOrderItemRow row : rows) {
            if (row.createdAt() == null) continue;
            LocalDate date = row.createdAt().atZone(BUSINESS_ZONE).toLocalDate();
            boolean isCurrent = !row.createdAt().isBefore(currentFromInstant);
            boolean isRevenueEligible = !isExcludedFromRevenue(row.status());

            if (isCurrent) {
                currentMetrics.record(row, isRevenueEligible);
            } else if (isRevenueEligible) {
                previousPeriodTotal = previousPeriodTotal.add(safeAmount(row.subtotal()));
            }

            if (isRevenueEligible) {
                buckets.computeIfAbsent(date, ignored -> new BucketAccumulator()).add(row);
            }
        }

        List<RevenuePointDto> series = new ArrayList<>(days);
        for (int i = 0; i < days; i++) {
            LocalDate d = currentStart.plusDays(i);
            LocalDate prevD = prevStart.plusDays(i);
            BucketAccumulator curr = buckets.getOrDefault(d, BucketAccumulator.EMPTY);
            BucketAccumulator prev = buckets.getOrDefault(prevD, BucketAccumulator.EMPTY);
            String label = days == 7 ? vietnameseDayOfWeek(d) : d.format(DAY_MONTH_FMT);
            series.add(new RevenuePointDto(
                    d.toString(),
                    label,
                    d.format(DAY_MONTH_FMT),
                    curr.revenue,
                    curr.orderIds.size(),
                    curr.directRevenue,
                    curr.auctionRevenue,
                    prev.revenue
            ));
        }

        return toSellerResponse(timeframe, currentMetrics, previousPeriodTotal, series);
    }

    private SellerOrderAnalyticsResponse buildMonthlySellerAnalytics(
            UUID sellerId,
            AnalyticsTimeframe timeframe,
            LocalDate today
    ) {
        YearMonth currentYm = YearMonth.from(today);
        YearMonth startYm = currentYm.minusMonths(11);
        YearMonth prevStartYm = startYm.minusMonths(12);

        Instant prevFromInstant = prevStartYm.atDay(1).atStartOfDay(BUSINESS_ZONE).toInstant();
        Instant currentFromInstant = startYm.atDay(1).atStartOfDay(BUSINESS_ZONE).toInstant();
        Instant toInstant = currentYm.plusMonths(1).atDay(1).atStartOfDay(BUSINESS_ZONE).toInstant();

        List<SellerOrderItemRow> rows = analyticsRepository.findSellerAnalyticsRows(
                sellerId, prevFromInstant, toInstant
        );

        Map<YearMonth, BucketAccumulator> buckets = new HashMap<>();
        SellerMetrics currentMetrics = new SellerMetrics();
        BigDecimal previousPeriodTotal = BigDecimal.ZERO;

        for (SellerOrderItemRow row : rows) {
            if (row.createdAt() == null) continue;
            YearMonth ym = YearMonth.from(row.createdAt().atZone(BUSINESS_ZONE));
            boolean isCurrent = !row.createdAt().isBefore(currentFromInstant);
            boolean isRevenueEligible = !isExcludedFromRevenue(row.status());

            if (isCurrent) {
                currentMetrics.record(row, isRevenueEligible);
            } else if (isRevenueEligible) {
                previousPeriodTotal = previousPeriodTotal.add(safeAmount(row.subtotal()));
            }

            if (isRevenueEligible) {
                buckets.computeIfAbsent(ym, ignored -> new BucketAccumulator()).add(row);
            }
        }

        List<RevenuePointDto> series = new ArrayList<>(12);
        for (int i = 0; i < 12; i++) {
            YearMonth ym = startYm.plusMonths(i);
            YearMonth prevYm = prevStartYm.plusMonths(i);
            BucketAccumulator curr = buckets.getOrDefault(ym, BucketAccumulator.EMPTY);
            BucketAccumulator prev = buckets.getOrDefault(prevYm, BucketAccumulator.EMPTY);
            String label = "Thg " + ym.getMonthValue();
            String dayLabel = String.format("Tháng %02d/%d", ym.getMonthValue(), ym.getYear());
            series.add(new RevenuePointDto(
                    ym.toString(),
                    label,
                    dayLabel,
                    curr.revenue,
                    curr.orderIds.size(),
                    curr.directRevenue,
                    curr.auctionRevenue,
                    prev.revenue
            ));
        }

        return toSellerResponse(timeframe, currentMetrics, previousPeriodTotal, series);
    }

    private SellerOrderAnalyticsResponse toSellerResponse(
            AnalyticsTimeframe timeframe,
            SellerMetrics metrics,
            BigDecimal previousPeriodTotal,
            List<RevenuePointDto> series
    ) {
        long totalOrders = metrics.eligibleOrderIds.size();
        long completedOrders = metrics.completedOrderIds.size();
        long pendingOrders = metrics.pendingOrderIds.size();
        long paidBaseOrders = metrics.paidBaseOrderIds.size();

        double completionRate = paidBaseOrders == 0
                ? 0.0
                : round2((completedOrders * 100.0) / paidBaseOrders);

        double growthRate;
        if (previousPeriodTotal.compareTo(BigDecimal.ZERO) > 0) {
            growthRate = round2(
                    metrics.totalRevenue.subtract(previousPeriodTotal)
                            .multiply(BigDecimal.valueOf(100))
                            .divide(previousPeriodTotal, 4, RoundingMode.HALF_UP)
                            .doubleValue()
            );
        } else {
            growthRate = metrics.totalRevenue.compareTo(BigDecimal.ZERO) > 0 ? 100.0 : 0.0;
        }

        BigDecimal averageOrderValue = totalOrders > 0
                ? metrics.totalRevenue.divide(BigDecimal.valueOf(totalOrders), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        return new SellerOrderAnalyticsResponse(
                timeframe.getCode(),
                timeframe.getLegacyRange(),
                metrics.totalRevenue,
                metrics.directRevenue,
                metrics.auctionRevenue,
                previousPeriodTotal,
                growthRate,
                totalOrders,
                completedOrders,
                pendingOrders,
                completionRate,
                averageOrderValue,
                series
        );
    }

    private List<CategoryRevenueDto> aggregateCategories(List<CategoryRevenueRow> rawRows) {
        Map<String, CategoryAccumulator> merged = new LinkedHashMap<>();
        BigDecimal grandTotal = BigDecimal.ZERO;

        for (CategoryRevenueRow row : rawRows) {
            BigDecimal rev = safeAmount(row.revenue());
            grandTotal = grandTotal.add(rev);
            String key = row.categoryId() != null ? row.categoryId().toString() : "OTHER";
            String name = (row.categoryName() != null && !row.categoryName().isBlank())
                    ? row.categoryName().trim()
                    : DEFAULT_CATEGORY_NAME;
            CategoryAccumulator acc = merged.computeIfAbsent(key, ignored -> new CategoryAccumulator(row.categoryId(), name));
            acc.upgradeNameIfFallback(name);
            acc.add(rev);
        }

        final BigDecimal denominator = grandTotal;
        return merged.values().stream()
                .sorted(Comparator.comparing((CategoryAccumulator a) -> a.revenue).reversed())
                .map(acc -> {
                    double pct = denominator.compareTo(BigDecimal.ZERO) > 0
                            ? round2(acc.revenue.multiply(BigDecimal.valueOf(100))
                            .divide(denominator, 4, RoundingMode.HALF_UP).doubleValue())
                            : 0.0;
                    return new CategoryRevenueDto(acc.categoryId, acc.name, acc.revenue, pct);
                })
                .toList();
    }

    private static boolean isExcludedFromRevenue(String status) {
        return status != null && REVENUE_EXCLUDED_STATUSES.contains(status);
    }

    private static BigDecimal safeAmount(BigDecimal amount) {
        return amount != null ? amount : BigDecimal.ZERO;
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static String vietnameseDayOfWeek(LocalDate date) {
        return switch (date.getDayOfWeek()) {
            case MONDAY -> "T2";
            case TUESDAY -> "T3";
            case WEDNESDAY -> "T4";
            case THURSDAY -> "T5";
            case FRIDAY -> "T6";
            case SATURDAY -> "T7";
            case SUNDAY -> "CN";
        };
    }

    private static final class SellerMetrics {
        BigDecimal totalRevenue = BigDecimal.ZERO;
        BigDecimal directRevenue = BigDecimal.ZERO;
        BigDecimal auctionRevenue = BigDecimal.ZERO;
        final Set<UUID> eligibleOrderIds = new HashSet<>();
        final Set<UUID> completedOrderIds = new HashSet<>();
        final Set<UUID> pendingOrderIds = new HashSet<>();
        final Set<UUID> paidBaseOrderIds = new HashSet<>();

        void record(SellerOrderItemRow row, boolean isRevenueEligible) {
            BigDecimal amount = safeAmount(row.subtotal());
            if (isRevenueEligible) {
                totalRevenue = totalRevenue.add(amount);
                if ("AUCTION".equalsIgnoreCase(row.source())) {
                    auctionRevenue = auctionRevenue.add(amount);
                } else {
                    directRevenue = directRevenue.add(amount);
                }
                if (row.orderId() != null) {
                    eligibleOrderIds.add(row.orderId());
                }
            }
            if (row.orderId() != null && row.status() != null) {
                if (OrderStatus.DELIVERED.name().equals(row.status())) {
                    completedOrderIds.add(row.orderId());
                }
                if (ACTIVE_PENDING_STATUSES.contains(row.status())) {
                    pendingOrderIds.add(row.orderId());
                }
                if (!OrderStatus.PENDING_PAYMENT.name().equals(row.status())) {
                    paidBaseOrderIds.add(row.orderId());
                }
            }
        }
    }

    private static final class BucketAccumulator {
        static final BucketAccumulator EMPTY = new BucketAccumulator();
        BigDecimal revenue = BigDecimal.ZERO;
        BigDecimal directRevenue = BigDecimal.ZERO;
        BigDecimal auctionRevenue = BigDecimal.ZERO;
        final Set<UUID> orderIds = new HashSet<>();

        void add(SellerOrderItemRow row) {
            BigDecimal amount = safeAmount(row.subtotal());
            revenue = revenue.add(amount);
            if ("AUCTION".equalsIgnoreCase(row.source())) {
                auctionRevenue = auctionRevenue.add(amount);
            } else {
                directRevenue = directRevenue.add(amount);
            }
            if (row.orderId() != null) {
                orderIds.add(row.orderId());
            }
        }
    }

    private static final class CategoryAccumulator {
        final UUID categoryId;
        String name;
        BigDecimal revenue = BigDecimal.ZERO;

        CategoryAccumulator(UUID categoryId, String name) {
            this.categoryId = categoryId;
            this.name = name;
        }

        void upgradeNameIfFallback(String candidateName) {
            if (DEFAULT_CATEGORY_NAME.equals(this.name)
                    && candidateName != null
                    && !candidateName.isBlank()
                    && !DEFAULT_CATEGORY_NAME.equals(candidateName)) {
                this.name = candidateName;
            }
        }

        void add(BigDecimal amount) {
            revenue = revenue.add(amount);
        }
    }
}
