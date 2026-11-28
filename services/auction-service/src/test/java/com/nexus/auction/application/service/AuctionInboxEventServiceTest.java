package com.nexus.auction.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.domain.event.AuctionCancelled;
import com.nexus.auction.domain.event.AuctionCompleted;
import com.nexus.auction.domain.event.AuctionPaymentTimeout;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.interfaces.rest.dto.InternalEventRequest;
import com.nexus.auction.worker.DatabaseTimeProvider;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuctionInboxEventServiceTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private DomainEventPublisher eventPublisher;

    @Mock
    private DatabaseTimeProvider timeProvider;

    private AuctionInboxEventService service;
    private Instant dbNow;

    @BeforeEach
    void setUp() {
        dbNow = Instant.parse("2026-11-11T10:00:00Z");
        lenient().when(timeProvider.now()).thenReturn(dbNow);
        service = new AuctionInboxEventService(
                jdbcTemplate,
                new ObjectMapper(),
                auctionRepository,
                eventPublisher,
                timeProvider
        );
    }

    @Test
    @DisplayName("Should skip processing when eventId is already PROCESSED in inbox_event")
    void processEvent_whenAlreadyProcessed_returnsFalseAndSkips() {
        UUID eventId = UUID.randomUUID();
        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId)))
                .thenReturn(List.of("PROCESSED"));

        InternalEventRequest req = new InternalEventRequest(
                eventId, "order.paid.v1", "commerce-service", Map.of(), "trace-1"
        );

        boolean processed = service.processEvent(req);

        assertThat(processed).isFalse();
        verify(auctionRepository, never()).findById(any());
        verify(eventPublisher, never()).publish(any(), any(), any(), any());
    }

    @Test
    @DisplayName("Luồng 3: Should transition SETTLED auction to COMPLETED on order.paid.v1 and publish auction.completed.v1")
    void processEvent_whenOrderPaid_marksCompletedAndPublishesEvent() {
        Auction settled = createSettledAuction();
        UUID orderId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalEventRequest req = new InternalEventRequest(
                eventId,
                "order.paid.v1",
                "commerce-service",
                Map.of(
                        "orderId", orderId.toString(),
                        "auctionId", settled.getId().toString()
                ),
                "trace-paid"
        );

        boolean processed = service.processEvent(req);

        assertThat(processed).isTrue();
        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.COMPLETED);
        assertThat(settled.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);

        ArgumentCaptor<AuctionCompleted> captor = ArgumentCaptor.forClass(AuctionCompleted.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(settled.getId().toString()),
                eq(AuctionCompleted.TYPE),
                captor.capture()
        );
        assertThat(captor.getValue().orderId()).isEqualTo(orderId);
        assertThat(captor.getValue().reservationId()).isEqualTo("RES-INBOX-1");
    }

    @Test
    @DisplayName("Luồng 4 & BR-14: Should transition SETTLED auction directly to UNPAID on confirmed buyer default order.cancelled.v1")
    void processEvent_whenOrderCancelled_marksUnpaidAndPublishesTimeoutEvent() {
        Auction settled = createSettledAuction();
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalEventRequest req = new InternalEventRequest(
                eventId,
                "order.cancelled.v1",
                "commerce-service",
                Map.of(
                        "auctionId", settled.getId().toString(),
                        "reasonCode", "PAYMENT_TIMEOUT"
                ),
                "trace-cancel"
        );

        boolean processed = service.processEvent(req);

        assertThat(processed).isTrue();
        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.UNPAID);
        assertThat(settled.getPaymentStatus()).isEqualTo(PaymentStatus.TIMEOUT);

        ArgumentCaptor<AuctionPaymentTimeout> captor = ArgumentCaptor.forClass(AuctionPaymentTimeout.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(settled.getId().toString()),
                eq(AuctionPaymentTimeout.TYPE),
                captor.capture()
        );
        assertThat(captor.getValue().auctionId()).isEqualTo(settled.getId());
    }

    @Test
    @DisplayName("Fail-Closed Safety: When reason is null or blank, do NOT penalize buyer (marks CANCELLED, releases inventory)")
    void processEvent_whenReasonIsNullOrBlank_failsClosedAndDoesNotPenalizeBuyer() {
        Auction settled = createSettledAuction();
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalEventRequest req = new InternalEventRequest(
                eventId,
                "order.cancelled.v1",
                "commerce-service",
                Map.of("auctionId", settled.getId().toString()),
                "trace-null-reason"
        );

        boolean processed = service.processEvent(req);

        assertThat(processed).isTrue();
        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.CANCELLED);
        verify(eventPublisher, never()).publish(any(), any(), eq(AuctionPaymentTimeout.TYPE), any());

        ArgumentCaptor<AuctionCancelled> captor = ArgumentCaptor.forClass(AuctionCancelled.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(settled.getId().toString()),
                eq(AuctionCancelled.TYPE),
                captor.capture()
        );
        assertThat(captor.getValue().auctionId()).isEqualTo(settled.getId());
    }

    @Test
    @DisplayName("Fail-Closed Safety: When reason is Vietnamese free-text or unknown, do NOT penalize buyer")
    void processEvent_whenReasonIsVietnameseOrUnknown_failsClosedAndDoesNotPenalizeBuyer() {
        Auction settled = createSettledAuction();
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalEventRequest req = new InternalEventRequest(
                eventId,
                "order.cancelled.v1",
                "commerce-service",
                Map.of(
                        "auctionId", settled.getId().toString(),
                        "reason", "Khách hàng đổi ý, sản phẩm có vết xước khi kiểm kho"
                ),
                "trace-vietnamese-reason"
        );

        boolean processed = service.processEvent(req);

        assertThat(processed).isTrue();
        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.CANCELLED);
        verify(eventPublisher, never()).publish(any(), any(), eq(AuctionPaymentTimeout.TYPE), any());

        ArgumentCaptor<AuctionCancelled> captor = ArgumentCaptor.forClass(AuctionCancelled.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(settled.getId().toString()),
                eq(AuctionCancelled.TYPE),
                captor.capture()
        );
        assertThat(captor.getValue().auctionId()).isEqualTo(settled.getId());
    }

    @Test
    @DisplayName("Actor Safety: When cancelledByRole is ADMIN or SYSTEM, do NOT penalize buyer")
    void processEvent_whenCancelledByAdminOrSystemRole_doesNotPenalizeBuyer() {
        Auction settled = createSettledAuction();
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalEventRequest req = new InternalEventRequest(
                eventId,
                "order.cancelled.v1",
                "commerce-service",
                Map.of(
                        "auctionId", settled.getId().toString(),
                        "cancelledByRole", "ADMIN",
                        "reason", "Hủy theo yêu cầu thanh tra hệ thống"
                ),
                "trace-admin-role"
        );

        boolean processed = service.processEvent(req);

        assertThat(processed).isTrue();
        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.CANCELLED);
        verify(eventPublisher, never()).publish(any(), any(), eq(AuctionPaymentTimeout.TYPE), any());
    }

    @Test
    @DisplayName("Non-buyer fault cancellation: When seller/admin cancels, transitions to CANCELLED and does NOT emit payment timeout penalty")
    void processEvent_whenOrderCancelledBySeller_marksCancelledAndPublishesAuctionCancelled() {
        Auction settled = createSettledAuction();
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalEventRequest req = new InternalEventRequest(
                eventId,
                "order.cancelled.v1",
                "commerce-service",
                Map.of(
                        "auctionId", settled.getId().toString(),
                        "reason", "Seller out of stock, order cancelled by seller"
                ),
                "trace-seller-cancel"
        );

        boolean processed = service.processEvent(req);

        assertThat(processed).isTrue();
        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.CANCELLED);

        // Verify AuctionCancelled was published instead of AuctionPaymentTimeout
        verify(eventPublisher, never()).publish(any(), any(), eq(AuctionPaymentTimeout.TYPE), any());
        ArgumentCaptor<AuctionCancelled> captor = ArgumentCaptor.forClass(AuctionCancelled.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(settled.getId().toString()),
                eq(AuctionCancelled.TYPE),
                captor.capture()
        );
        assertThat(captor.getValue().auctionId()).isEqualTo(settled.getId());
    }

    @Test
    @DisplayName("Idempotency: Duplicate order.cancelled.v1 when auction already UNPAID is skipped safely")
    void processEvent_whenAuctionAlreadyUnpaid_skipsDuplicateOrderCancelled() {
        Auction unpaid = createSettledAuction();
        unpaid.markUnpaid(dbNow);
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(unpaid.getId())).thenReturn(Optional.of(unpaid));

        InternalEventRequest req = new InternalEventRequest(
                eventId,
                "order.cancelled.v1",
                "commerce-service",
                Map.of("auctionId", unpaid.getId().toString()),
                "trace-dup-cancel"
        );

        boolean processed = service.processEvent(req);

        assertThat(processed).isTrue();
        verify(auctionRepository, never()).save(any());
        verify(eventPublisher, never()).publish(any(), any(), any(), any());
    }

    @Test
    @DisplayName("Exception Case E8: Should force-cancel open ACTIVE auction when product.deleted.v1 is received")
    void processEvent_whenProductDeleted_forceCancelsOpenAuction() {
        Instant start = dbNow.minus(1, ChronoUnit.HOURS);
        Instant end = dbNow.plus(2, ChronoUnit.HOURS);
        Auction active = Auction.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                new BigDecimal("100000"),
                new BigDecimal("10000"),
                VisibilityType.PUBLIC,
                start,
                end,
                Set.of(),
                false,
                0L,
                start.minus(5, ChronoUnit.MINUTES)
        );
        active.setReservationId("RES-E8");
        active.activate(start);
        active.placeBid(UUID.randomUUID(), new BigDecimal("120000"), start.plus(10, ChronoUnit.MINUTES), true);

        UUID eventId = UUID.randomUUID();
        when(jdbcTemplate.queryForList(
                eq("SELECT status FROM inbox_event WHERE event_id = ?"),
                eq(String.class),
                eq(eventId)
        )).thenReturn(List.of());

        when(jdbcTemplate.queryForList(anyString(), eq(UUID.class), eq(active.getProductId())))
                .thenReturn(List.of(active.getId()));
        when(auctionRepository.findById(active.getId())).thenReturn(Optional.of(active));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalEventRequest req = new InternalEventRequest(
                eventId,
                "product.deleted.v1",
                "catalog-service",
                Map.of("productId", active.getProductId().toString()),
                "trace-e8"
        );

        boolean processed = service.processEvent(req);

        assertThat(processed).isTrue();
        assertThat(active.getStatus()).isEqualTo(AuctionStatus.CANCELLED);
        assertThat(active.getCancelledByAdmin()).isTrue();
        assertThat(active.getCancelReason()).contains("E8");

        ArgumentCaptor<AuctionCancelled> captor = ArgumentCaptor.forClass(AuctionCancelled.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(active.getId().toString()),
                eq(AuctionCancelled.TYPE),
                captor.capture()
        );
        assertThat(captor.getValue().previousStatus()).isEqualTo(AuctionStatus.ACTIVE);
        assertThat(captor.getValue().reservationId()).isEqualTo("RES-E8");
    }

    private Auction createSettledAuction() {
        Instant start = dbNow.minus(4, ChronoUnit.HOURS);
        Instant end = dbNow.minus(1, ChronoUnit.HOURS);
        Auction a = Auction.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                new BigDecimal("100000"),
                new BigDecimal("10000"),
                VisibilityType.PUBLIC,
                start,
                end,
                Set.of(),
                false,
                0L,
                start.minus(5, ChronoUnit.MINUTES)
        );
        a.setReservationId("RES-INBOX-1");
        a.activate(start);
        a.placeBid(UUID.randomUUID(), new BigDecimal("150000"), start.plus(30, ChronoUnit.MINUTES), true);
        a.settle(end, Duration.ofHours(24));
        return a;
    }

    @Test
    @DisplayName("Deposit Offset: order.paid.v1 with depositSettled=true marks winner deposit SETTLED without double refund")
    void processEvent_whenOrderPaidWithDepositSettled_marksSettledOnly() {
        var depositService = org.mockito.Mockito.mock(com.nexus.auction.application.port.in.AuctionDepositUseCase.class);
        AuctionInboxEventService svcWithDeposit = new AuctionInboxEventService(
                jdbcTemplate, new ObjectMapper(), auctionRepository, eventPublisher, timeProvider, depositService
        );
        Auction settled = createSettledAuction();
        settled.setDepositRequired(true);
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        svcWithDeposit.processEvent(new InternalEventRequest(
                eventId,
                "order.paid.v1",
                "commerce-service",
                Map.of(
                        "orderId", UUID.randomUUID().toString(),
                        "auctionId", settled.getId().toString(),
                        "depositSettled", true
                ),
                "trace-dep-settled"
        ));

        verify(depositService).markWinnerDepositSettled(settled.getId(), settled.getWinnerId());
        verify(depositService, never()).settleWinnerDepositOnPayment(any(), any());
        verify(depositService, never()).releaseWinnerDepositOnPayment(any(), any());
    }

    @Test
    @DisplayName("Deposit Offset: order.paid.v1 with depositOffsetPending=true settles held VNPay deposit")
    void processEvent_whenOrderPaidWithDepositOffsetPending_settlesDeposit() {
        var depositService = org.mockito.Mockito.mock(com.nexus.auction.application.port.in.AuctionDepositUseCase.class);
        AuctionInboxEventService svcWithDeposit = new AuctionInboxEventService(
                jdbcTemplate, new ObjectMapper(), auctionRepository, eventPublisher, timeProvider, depositService
        );
        Auction settled = createSettledAuction();
        settled.setDepositRequired(true);
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        svcWithDeposit.processEvent(new InternalEventRequest(
                eventId,
                "order.paid.v1",
                "commerce-service",
                Map.of(
                        "orderId", UUID.randomUUID().toString(),
                        "auctionId", settled.getId().toString(),
                        "depositOffsetPending", true
                ),
                "trace-dep-vnpay"
        ));

        verify(depositService).settleWinnerDepositOnPayment(settled.getId(), settled.getWinnerId());
        verify(depositService, never()).markWinnerDepositSettled(any(), any());
        verify(depositService, never()).releaseWinnerDepositOnPayment(any(), any());
    }

    @Test
    @DisplayName("SCRUM-193 Contract: Buyer cancelling PENDING_PAYMENT auction order (BUYER_REFUSED_PAYMENT) marks UNPAID and forfeits held deposit to Seller")
    void processEvent_whenBuyerCancelsAuctionOrderWithRefusedPaymentCode_marksUnpaidAndForfeitsDeposit() {
        var depositService = org.mockito.Mockito.mock(com.nexus.auction.application.port.in.AuctionDepositUseCase.class);
        AuctionInboxEventService svcWithDeposit = new AuctionInboxEventService(
                jdbcTemplate, new ObjectMapper(), auctionRepository, eventPublisher, timeProvider, depositService
        );
        Auction settled = createSettledAuction();
        settled.setDepositRequired(true);
        settled.setDepositAmount(new BigDecimal("500000"));
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        svcWithDeposit.processEvent(new InternalEventRequest(
                eventId,
                "order.cancelled.v1",
                "commerce-service",
                Map.of(
                        "orderId", UUID.randomUUID().toString(),
                        "auctionId", settled.getId().toString(),
                        "cancelledByRole", "BUYER",
                        "actorRole", "BUYER",
                        "reasonCode", "BUYER_REFUSED_PAYMENT",
                        "reason", "Tôi đổi ý không mua nữa"
                ),
                "trace-buyer-cancel"
        ));

        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.UNPAID);
        verify(depositService).forfeitDepositToSeller(
                settled.getId(), settled.getWinnerId(), settled.getSellerId(), new BigDecimal("500000")
        );
        verify(depositService, never()).releaseAllDeposits(any());
    }

    @Test
    @DisplayName("SCRUM-193 Contract: Seller cancelling auction order (SELLER_CANCELLED) marks CANCELLED and refunds all deposits without penalizing Buyer")
    void processEvent_whenSellerCancelsAuctionOrder_marksCancelledAndReleasesAllDeposits() {
        var depositService = org.mockito.Mockito.mock(com.nexus.auction.application.port.in.AuctionDepositUseCase.class);
        AuctionInboxEventService svcWithDeposit = new AuctionInboxEventService(
                jdbcTemplate, new ObjectMapper(), auctionRepository, eventPublisher, timeProvider, depositService
        );
        Auction settled = createSettledAuction();
        settled.setDepositRequired(true);
        settled.setDepositAmount(new BigDecimal("500000"));
        UUID eventId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(anyString(), eq(String.class), eq(eventId))).thenReturn(List.of());
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        svcWithDeposit.processEvent(new InternalEventRequest(
                eventId,
                "order.cancelled.v1",
                "commerce-service",
                Map.of(
                        "orderId", UUID.randomUUID().toString(),
                        "auctionId", settled.getId().toString(),
                        "cancelledByRole", "SELLER",
                        "actorRole", "SELLER",
                        "reasonCode", "SELLER_CANCELLED",
                        "reason", "Kho báo lỗi ngoại quan"
                ),
                "trace-seller-cancel"
        ));

        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.CANCELLED);
        verify(depositService).releaseAllDeposits(settled.getId());
        verify(depositService, never()).forfeitDepositToSeller(any(), any(), any(), any());
    }
}

