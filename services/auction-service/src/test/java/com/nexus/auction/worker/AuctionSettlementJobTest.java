package com.nexus.auction.worker;

import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.domain.event.AuctionFailed;
import com.nexus.auction.domain.event.AuctionSettled;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.BidStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.BidJpaRepository;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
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
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuctionSettlementJobTest {

    @Mock
    private AuctionJpaRepository auctionJpaRepository;

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private BidJpaRepository bidJpaRepository;

    @Mock
    private DomainEventPublisher eventPublisher;

    @Mock
    private DatabaseTimeProvider timeProvider;

    @Mock
    private TransactionTemplate transactionTemplate;

    @Mock
    private AuctionRoomCache roomCache;

    private AuctionSettlementJob job;
    private Instant dbNow;

    @BeforeEach
    void setUp() {
        dbNow = Instant.parse("2026-11-10T12:00:00Z");
        lenient().when(timeProvider.now()).thenReturn(dbNow);
        lenient().when(transactionTemplate.execute(any())).thenAnswer(invocation -> {
            TransactionCallback<?> callback = invocation.getArgument(0);
            TransactionStatus status = new SimpleTransactionStatus();
            return callback.doInTransaction(status);
        });

        job = new AuctionSettlementJob(
                auctionJpaRepository,
                auctionRepository,
                bidJpaRepository,
                eventPublisher,
                timeProvider,
                transactionTemplate,
                24L
        );
        job.setRoomCache(roomCache);
    }

    @Test
    @DisplayName("SRS 3.5.3.4 & BR-13: Should settle ended auction with winner, set 24h deadline, and publish auction.settled.v1")
    void settleEndedAuctions_withBids_transitionsToSettledAndPublishesEvent() {
        Instant start = dbNow.minus(2, ChronoUnit.HOURS);
        Instant end = dbNow.minus(1, ChronoUnit.MINUTES);
        Auction active = createActiveAuction(start, end);
        UUID bidderId = UUID.randomUUID();
        active.placeBid(bidderId, new BigDecimal("150000"), start.plus(30, ChronoUnit.MINUTES), true);

        AuctionEntity entity = mock(AuctionEntity.class);
        when(entity.getId()).thenReturn(active.getId());

        when(auctionJpaRepository.findByStatusAndEndTimeLessThanEqual(AuctionStatus.ACTIVE, dbNow))
                .thenReturn(List.of(entity));
        when(auctionRepository.findById(active.getId())).thenReturn(Optional.of(active));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bidJpaRepository.updateStatusByAuctionId(active.getId(), BidStatus.WINNING, BidStatus.WON)).thenReturn(1);

        int count = job.settleEndedAuctions();

        assertThat(count).isEqualTo(1);
        assertThat(active.getStatus()).isEqualTo(AuctionStatus.SETTLED);
        assertThat(active.getWinnerId()).isEqualTo(bidderId);
        assertThat(active.getFinalPrice()).isEqualByComparingTo("150000");
        assertThat(active.getPaymentStatus()).isEqualTo(PaymentStatus.PENDING);
        assertThat(active.getPaymentDeadlineAt()).isEqualTo(dbNow.plus(Duration.ofHours(24)));

        ArgumentCaptor<AuctionSettled> eventCaptor = ArgumentCaptor.forClass(AuctionSettled.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(active.getId().toString()),
                eq(AuctionSettled.TYPE),
                eventCaptor.capture()
        );
        assertThat(eventCaptor.getValue().winnerId()).isEqualTo(bidderId);
        assertThat(eventCaptor.getValue().finalPrice()).isEqualByComparingTo("150000");
        assertThat(eventCaptor.getValue().paymentDeadlineAt()).isEqualTo(dbNow.plus(Duration.ofHours(24)));
        verify(roomCache).evict(active.getId());
    }

    @Test
    @DisplayName("BR-13: Should transition ended auction with 0 bids to FAILED and publish auction.failed.v1")
    void settleEndedAuctions_withZeroBids_transitionsToFailedAndPublishesEvent() {
        Instant start = dbNow.minus(2, ChronoUnit.HOURS);
        Instant end = dbNow.minus(1, ChronoUnit.MINUTES);
        Auction active = createActiveAuction(start, end);
        active.setReservationId("RES-ZERO-BIDS");

        AuctionEntity entity = mock(AuctionEntity.class);
        when(entity.getId()).thenReturn(active.getId());

        when(auctionJpaRepository.findByStatusAndEndTimeLessThanEqual(AuctionStatus.ACTIVE, dbNow))
                .thenReturn(List.of(entity));
        when(auctionRepository.findById(active.getId())).thenReturn(Optional.of(active));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        int count = job.settleEndedAuctions();

        assertThat(count).isEqualTo(1);
        assertThat(active.getStatus()).isEqualTo(AuctionStatus.FAILED);
        assertThat(active.getWinnerId()).isNull();

        ArgumentCaptor<AuctionFailed> eventCaptor = ArgumentCaptor.forClass(AuctionFailed.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(active.getId().toString()),
                eq(AuctionFailed.TYPE),
                eventCaptor.capture()
        );
        assertThat(eventCaptor.getValue().reservationId()).isEqualTo("RES-ZERO-BIDS");
        verify(roomCache).evict(active.getId());
    }

    @Test
    @DisplayName("Exception Case E2: Should skip settlement if anti-sniping bid extended endTime beyond dbNow")
    void settleSingleAuction_whenEndTimeExtendedByAntiSniping_skipsSettlement() {
        Instant start = dbNow.minus(2, ChronoUnit.HOURS);
        Instant extendedEnd = dbNow.plus(4, ChronoUnit.MINUTES);
        Auction active = createActiveAuction(start, extendedEnd);

        when(auctionRepository.findById(active.getId())).thenReturn(Optional.of(active));

        boolean settled = job.settleSingleAuction(active.getId(), dbNow);

        assertThat(settled).isFalse();
        assertThat(active.getStatus()).isEqualTo(AuctionStatus.ACTIVE);
        verify(auctionRepository, never()).save(any());
        verify(eventPublisher, never()).publish(any(), any(), any(), any());
    }

    @Test
    @DisplayName("Exception Case E2: Should back off safely on OptimisticLockingFailureException")
    void settleSingleAuction_whenOptimisticLockConflict_returnsFalse() {
        Instant start = dbNow.minus(2, ChronoUnit.HOURS);
        Instant end = dbNow.minus(1, ChronoUnit.MINUTES);
        Auction active = createActiveAuction(start, end);
        when(auctionRepository.findById(active.getId())).thenReturn(Optional.of(active));
        when(auctionRepository.save(any(Auction.class)))
                .thenThrow(new OptimisticLockingFailureException("Boundary race CAS"));

        boolean settled = job.settleSingleAuction(active.getId(), dbNow);

        assertThat(settled).isFalse();
        verify(eventPublisher, never()).publish(any(), any(), any(), any());
    }

    private Auction createActiveAuction(Instant start, Instant end) {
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
        a.activate(start);
        return a;
    }
}
