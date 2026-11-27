package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.InternalCommerceEventRequest;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuctionOrderEventHandlerServiceTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private OrderStatusHistoryRepository orderStatusHistoryRepository;

    private AuctionOrderEventHandlerService service;

    @BeforeEach
    void setUp() {
        service = new AuctionOrderEventHandlerService(
                jdbcTemplate,
                new ObjectMapper(),
                orderRepository,
                orderStatusHistoryRepository
        );
    }

    @Test
    @DisplayName("SRS 3.5.3.4: Should create Order (source=AUCTION, status=PENDING_PAYMENT) when auction.settled.v1 is received")
    void processEvent_whenAuctionSettled_createsPendingPaymentAuctionOrder() {
        UUID eventId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(orderRepository.findByAuctionId(auctionId)).thenReturn(Optional.empty());
        when(orderRepository.findByIdempotencyKey("AUCTION-" + auctionId)).thenReturn(Optional.empty());
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalCommerceEventRequest request = new InternalCommerceEventRequest(
                eventId,
                "auction.settled.v1",
                "auction-service",
                Map.of(
                        "auctionId", auctionId.toString(),
                        "winnerId", winnerId.toString(),
                        "productId", productId.toString(),
                        "skuId", skuId.toString(),
                        "sellerId", sellerId.toString(),
                        "finalPrice", 750000,
                        "productNameSnapshot", "Limited Watch",
                        "paymentDeadlineAt", "2026-11-12T10:00:00Z"
                ),
                "trace-settled"
        );

        boolean processed = service.processEvent(request);

        assertThat(processed).isTrue();
        ArgumentCaptor<Order> orderCaptor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepository).save(orderCaptor.capture());

        Order created = orderCaptor.getValue();
        assertThat(created.getSource()).isEqualTo("AUCTION");
        assertThat(created.getAuctionId()).isEqualTo(auctionId);
        assertThat(created.getUserId()).isEqualTo(winnerId);
        assertThat(created.getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(created.getTotalAmount()).isEqualByComparingTo(new BigDecimal("750000"));
        assertThat(created.getPaymentDeadlineAt()).isEqualTo(Instant.parse("2026-11-12T10:00:00Z"));
        assertThat(created.getItems()).hasSize(1);
        assertThat(created.getItems().get(0).getProductName()).isEqualTo("Limited Watch");

        verify(orderStatusHistoryRepository).save(any(OrderStatusHistory.class));
    }

    @Test
    @DisplayName("SCRUM-226: Should populate winner default shippingAddress when auction.settled.v1 creates order")
    void processEvent_whenAuctionSettledAndWinnerHasDefaultAddress_populatesShippingAddressSnapshot() {
        UUID eventId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        UUID winnerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID addressId = UUID.randomUUID();

        var addressClient = org.mockito.Mockito.mock(com.nexus.commerce.application.port.out.UserAddressClientPort.class);
        service.setUserAddressClientPort(addressClient);
        when(addressClient.getDefaultUserAddress(winnerId)).thenReturn(Optional.of(
                new com.nexus.commerce.application.port.out.UserAddressClientPort.UserAddressSnapshot(
                        addressId,
                        winnerId,
                        "SHIPPING",
                        "Home",
                        "Thai Tan Phu",
                        "0909123456",
                        "45 Le Loi",
                        null,
                        "Phường Bến Nghé",
                        "Thành phố Hồ Chí Minh",
                        "Vietnam",
                        "45 Le Loi, Phường Bến Nghé, Thành phố Hồ Chí Minh",
                        null,
                        "79",
                        "26734",
                        202L,
                        20101L,
                        "MAPPED",
                        "2025-07-v1",
                        "VERIFIED",
                        "VIETMAP",
                        "STREET",
                        "NOT_CHECKED",
                        Instant.parse("2026-11-20T10:00:00Z"),
                        "45 Le Loi",
                        null,
                        null,
                        null,
                        null,
                        true
                )
        ));

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(orderRepository.findByAuctionId(auctionId)).thenReturn(Optional.empty());
        when(orderRepository.findByIdempotencyKey("AUCTION-" + auctionId)).thenReturn(Optional.empty());
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalCommerceEventRequest request = new InternalCommerceEventRequest(
                eventId,
                "auction.settled.v1",
                "auction-service",
                Map.of(
                        "auctionId", auctionId.toString(),
                        "winnerId", winnerId.toString(),
                        "productId", productId.toString(),
                        "skuId", skuId.toString(),
                        "sellerId", sellerId.toString(),
                        "finalPrice", 3000000,
                        "productNameSnapshot", "Auction Camera",
                        "paymentDeadlineAt", "2026-11-23T10:00:00Z"
                ),
                "trace-settled-address"
        );

        boolean processed = service.processEvent(request);

        assertThat(processed).isTrue();
        ArgumentCaptor<Order> orderCaptor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepository).save(orderCaptor.capture());

        Order created = orderCaptor.getValue();
        assertThat(created.getShippingAddress()).isNotBlank();
        assertThat(created.getShippingAddress()).contains("Thai Tan Phu");
        assertThat(created.getShippingAddress()).contains("45 Le Loi");
    }

    @Test
    @DisplayName("E3 & E7: Should cancel PENDING_PAYMENT auction order when auction.payment.timeout.v1 is received")
    void processEvent_whenPaymentTimeout_cancelsPendingOrder() {
        UUID eventId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        Order pendingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-AUC-001")
                .source("AUCTION")
                .auctionId(auctionId)
                .status(OrderStatus.PENDING_PAYMENT)
                .build();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(orderRepository.findByAuctionId(auctionId)).thenReturn(Optional.of(pendingOrder));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalCommerceEventRequest request = new InternalCommerceEventRequest(
                eventId,
                "auction.payment.timeout.v1",
                "auction-service",
                Map.of("auctionId", auctionId.toString()),
                "trace-timeout"
        );

        boolean processed = service.processEvent(request);

        assertThat(processed).isTrue();
        assertThat(pendingOrder.getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(pendingOrder.getCancelledAt()).isNotNull();
        verify(orderStatusHistoryRepository).save(any(OrderStatusHistory.class));
    }

    @Test
    @DisplayName("E3 & E7 CAS Guard: Should handle OptimisticLockingFailureException gracefully when VNPAY IPN wins the race")
    void processEvent_whenOptimisticLockConflictOnCancel_doesNotThrow() {
        UUID eventId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        Order pendingOrder = Order.builder()
                .orderId(UUID.randomUUID())
                .source("AUCTION")
                .auctionId(auctionId)
                .status(OrderStatus.PENDING_PAYMENT)
                .build();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(orderRepository.findByAuctionId(auctionId)).thenReturn(Optional.of(pendingOrder));
        when(orderRepository.save(any(Order.class))).thenThrow(new OptimisticLockingFailureException("IPN won"));

        InternalCommerceEventRequest request = new InternalCommerceEventRequest(
                eventId,
                "auction.cancelled.v1",
                "auction-service",
                Map.of("auctionId", auctionId.toString()),
                "trace-cas"
        );

        boolean processed = service.processEvent(request);

        assertThat(processed).isTrue();
        verify(orderStatusHistoryRepository, never()).save(any());
    }
}

