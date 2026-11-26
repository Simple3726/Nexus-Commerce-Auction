package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.response.*;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.repository.OrderAnalyticsRepository;
import com.nexus.commerce.domain.repository.OrderAnalyticsRepository.AdminOrderSummaryRow;
import com.nexus.commerce.domain.repository.OrderAnalyticsRepository.CategoryRevenueRow;
import com.nexus.commerce.domain.repository.OrderAnalyticsRepository.SellerOrderItemRow;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrderAnalyticsApplicationServiceTest {

    @Mock
    private OrderAnalyticsRepository analyticsRepository;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private OrderApplicationService orderApplicationService;

    private OrderAnalyticsApplicationService service;

    private static final Instant FIXED_NOW = Instant.parse("2026-11-14T05:00:00Z"); // 2026-11-14 12:00 Asia/Ho_Chi_Minh

    @BeforeEach
    void setUp() {
        Clock fixedClock = Clock.fixed(FIXED_NOW, ZoneId.of("Asia/Ho_Chi_Minh"));
        service = new OrderAnalyticsApplicationService(
                analyticsRepository,
                orderRepository,
                orderApplicationService,
                fixedClock
        );
    }

    @Test
    void sellerAnalytics7D_excludesCancelledPendingAndRefundedAndFillsMissingDaysWithZero() {
        UUID sellerId = UUID.randomUUID();
        UUID o1 = UUID.randomUUID();
        UUID o2 = UUID.randomUUID();
        UUID o3 = UUID.randomUUID();
        UUID o4 = UUID.randomUUID();
        UUID oPrev = UUID.randomUUID();

        List<SellerOrderItemRow> rows = List.of(
                // Current 7D: 2026-11-08 .. 2026-11-14
                new SellerOrderItemRow(o1, OrderStatus.DELIVERED.name(), "CART",
                        Instant.parse("2026-11-14T02:00:00Z"), new BigDecimal("500000")),
                new SellerOrderItemRow(o2, OrderStatus.PENDING_PAYMENT.name(), "AUCTION",
                        Instant.parse("2026-11-13T03:00:00Z"), new BigDecimal("300000")),
                new SellerOrderItemRow(o3, OrderStatus.CANCELLED.name(), "CART",
                        Instant.parse("2026-11-13T04:00:00Z"), new BigDecimal("999000")),
                new SellerOrderItemRow(o4, OrderStatus.REFUNDED.name(), "CART",
                        Instant.parse("2026-11-12T04:00:00Z"), new BigDecimal("250000")),
                // Previous 7D: 2026-11-01 .. 2026-11-07
                new SellerOrderItemRow(oPrev, OrderStatus.DELIVERED.name(), "CART",
                        Instant.parse("2026-11-06T03:00:00Z"), new BigDecimal("400000"))
        );

        when(analyticsRepository.findSellerAnalyticsRows(eq(sellerId), any(), any()))
                .thenReturn(rows);

        SellerOrderAnalyticsResponse res = service.getSellerAnalytics(sellerId, AnalyticsTimeframe.SEVEN_DAYS);

        assertThat(res.timeframe()).isEqualTo("7D");
        assertThat(res.series()).hasSize(7);
        assertThat(res.totalRevenue()).isEqualByComparingTo("500000"); // excludes PENDING_PAYMENT 300k, CANCELLED 999k, REFUNDED 250k
        assertThat(res.directRevenue()).isEqualByComparingTo("500000");
        assertThat(res.auctionRevenue()).isEqualByComparingTo("0");
        assertThat(res.previousPeriodTotal()).isEqualByComparingTo("400000");
        assertThat(res.growthRate()).isEqualTo(25.0);
        assertThat(res.totalOrders()).isEqualTo(1); // o1 only
        assertThat(res.completedOrders()).isEqualTo(1); // o1
        // paidBaseOrders = {o1, o3, o4} (excludes PENDING_PAYMENT o2) -> 1/3 = 33.33%
        assertThat(res.completionRate()).isEqualTo(33.33);

        // Empty days have 0
        assertThat(res.series().get(0).revenue()).isEqualByComparingTo("0");
        assertThat(res.series().get(0).orders()).isZero();
        assertThat(res.series().get(6).date()).isEqualTo("2026-11-14");
        assertThat(res.series().get(6).revenue()).isEqualByComparingTo("500000");
    }

    @Test
    void sellerAnalytics1Y_groupsBy12Months() {
        UUID sellerId = UUID.randomUUID();
        when(analyticsRepository.findSellerAnalyticsRows(eq(sellerId), any(), any()))
                .thenReturn(List.of());

        SellerOrderAnalyticsResponse res = service.getSellerAnalytics(sellerId, AnalyticsTimeframe.ONE_YEAR);

        assertThat(res.timeframe()).isEqualTo("1Y");
        assertThat(res.series()).hasSize(12);
        assertThat(res.series().get(0).date()).isEqualTo("2025-12");
        assertThat(res.series().get(11).date()).isEqualTo("2026-11");
        assertThat(res.completionRate()).isEqualTo(0.0);
        assertThat(res.totalRevenue()).isEqualByComparingTo("0");
    }

    @Test
    void timeframeParsing_handlesValidAndInvalidInputs() {
        assertThat(AnalyticsTimeframe.fromParams(null, null)).isEqualTo(AnalyticsTimeframe.SEVEN_DAYS);
        assertThat(AnalyticsTimeframe.fromParams("30d", null)).isEqualTo(AnalyticsTimeframe.THIRTY_DAYS);
        assertThat(AnalyticsTimeframe.fromParams("90D", null)).isEqualTo(AnalyticsTimeframe.NINETY_DAYS);
        assertThat(AnalyticsTimeframe.fromParams("1Y", null)).isEqualTo(AnalyticsTimeframe.ONE_YEAR);
        assertThat(AnalyticsTimeframe.fromParams(null, "12m")).isEqualTo(AnalyticsTimeframe.ONE_YEAR);

        assertThatThrownBy(() -> AnalyticsTimeframe.fromParams("5D", null))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void adminAnalytics_aggregatesGmvTopSellersAndCategories() {
        UUID cat1 = UUID.randomUUID();
        UUID seller1 = UUID.randomUUID();

        when(analyticsRepository.summarizeAdminOrders(anyCollection(), anyCollection()))
                .thenReturn(new AdminOrderSummaryRow(
                        new BigDecimal("1000000"),
                        new BigDecimal("700000"),
                        new BigDecimal("300000"),
                        new BigDecimal("500000"),
                        4L,
                        2L,
                        4L
                ));
        when(orderRepository.findRecentOrders(10)).thenReturn(List.of());
        when(analyticsRepository.findTopSellers(anyCollection(), eq(5)))
                .thenReturn(List.of(new TopSellerDto(seller1, new BigDecimal("750000"), 3L)));
        when(analyticsRepository.findRevenueByCategory(anyCollection()))
                .thenReturn(List.of(
                        new CategoryRevenueRow(cat1, "Điện tử", new BigDecimal("750000")),
                        new CategoryRevenueRow(null, null, new BigDecimal("250000"))
                ));

        AdminOrderAnalyticsResponse res = service.getAdminAnalytics();

        assertThat(res.totalGmv()).isEqualByComparingTo("1000000");
        assertThat(res.totalOrders()).isEqualTo(4L);
        assertThat(res.completionRate()).isEqualTo(50.0);
        assertThat(res.topSellers()).hasSize(1);
        assertThat(res.revenueByCategory()).hasSize(2);
        assertThat(res.revenueByCategory().get(0).name()).isEqualTo("Điện tử");
        assertThat(res.revenueByCategory().get(0).percentage()).isEqualTo(75.0);
        assertThat(res.revenueByCategory().get(1).name()).isEqualTo("Khác");
        assertThat(res.revenueByCategory().get(1).percentage()).isEqualTo(25.0);
    }

    @Test
    void adminAnalytics_usesOfficialEscrowStatusesAndUpgradesFallbackCategoryNamesAndBackfills() {
        UUID cat1 = UUID.randomUUID();
        UUID missingProductId = UUID.randomUUID();
        com.nexus.commerce.application.port.out.CatalogClientPort catalogClient =
                org.mockito.Mockito.mock(com.nexus.commerce.application.port.out.CatalogClientPort.class);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "catalogClientPort", catalogClient);

        when(analyticsRepository.findDistinctProductIdsWithMissingCategory()).thenReturn(List.of(missingProductId));
        when(catalogClient.getProductCategories(List.of(missingProductId)))
                .thenReturn(java.util.Map.of(
                        missingProductId,
                        new com.nexus.commerce.application.port.out.CatalogCategorySnapshot(cat1, "Đồng hồ")
                ));
        when(analyticsRepository.backfillCategoryByProductId(missingProductId, cat1, "Đồng hồ")).thenReturn(1);

        when(analyticsRepository.summarizeAdminOrders(anyCollection(), anyCollection()))
                .thenReturn(new AdminOrderSummaryRow(
                        new BigDecimal("2000000"),
                        new BigDecimal("1200000"),
                        new BigDecimal("800000"),
                        new BigDecimal("600000"),
                        5L,
                        2L,
                        4L,
                        2L
                ));
        when(orderRepository.findRecentOrders(10)).thenReturn(List.of());
        when(analyticsRepository.findTopSellers(anyCollection(), eq(5))).thenReturn(List.of());
        when(analyticsRepository.findRevenueByCategory(anyCollection()))
                .thenReturn(List.of(
                        new CategoryRevenueRow(cat1, null, new BigDecimal("200000")),
                        new CategoryRevenueRow(cat1, "Đồng hồ", new BigDecimal("800000"))
                ));

        AdminOrderAnalyticsResponse res = service.getAdminAnalytics();

        assertThat(OrderAnalyticsApplicationService.ESCROW_STATUSES)
                .containsExactlyInAnyOrder("PAID", "CONFIRMED", "PROCESSING", "SHIPPED")
                .doesNotContain("DELIVERED", "PENDING_PAYMENT");
        assertThat(res.escrowLocked()).isEqualByComparingTo("600000");
        assertThat(res.escrowLockedCount()).isEqualTo(2L);
        assertThat(res.revenueByCategory()).singleElement().satisfies(cat -> {
            assertThat(cat.categoryId()).isEqualTo(cat1);
            assertThat(cat.name()).isEqualTo("Đồng hồ");
            assertThat(cat.revenue()).isEqualByComparingTo("1000000");
            assertThat(cat.percentage()).isEqualTo(100.0);
        });
    }
}
