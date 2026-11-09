package com.nexus.auction.worker;

import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.domain.event.AuctionPaymentTimeout;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.PaymentStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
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
class AuctionPaymentTimeoutJobTest {

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private AuctionJpaRepository auctionJpaRepository;

    @Mock
    private DomainEventPublisher eventPublisher;

    @Mock
    private DatabaseTimeProvider timeProvider;

    @Mock
    private TransactionTemplate transactionTemplate;

    private AuctionPaymentTimeoutJob job;
    private Instant dbNow;

    @BeforeEach
    void setUp() {
        dbNow = Instant.parse("2026-11-12T12:00:00Z");
        lenient().when(timeProvider.now()).thenReturn(dbNow);
        lenient().when(transactionTemplate.execute(any())).thenAnswer(invocation -> {
            TransactionCallback<?> callback = invocation.getArgument(0);
            TransactionStatus status = new SimpleTransactionStatus();
            return callback.doInTransaction(status);
        });

        job = new AuctionPaymentTimeoutJob(
                auctionRepository,
                auctionJpaRepository,
                null,
                eventPublisher,
                timeProvider,
                transactionTemplate
        );
    }

    @Test
    @DisplayName("BR-14: Should transition expired SETTLED auction directly to UNPAID (no runner-up fallback) and publish auction.payment.timeout.v1")
    void processExpiredSettlements_whenDeadlinePassed_marksUnpaidAndPublishesTimeoutEvent() {
        Instant start = dbNow.minus(30, ChronoUnit.HOURS);
        Instant end = dbNow.minus(26, ChronoUnit.HOURS);
        Instant settledAt = dbNow.minus(25, ChronoUnit.HOURS);

        Auction settled = Auction.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                new BigDecimal("200000"),
                new BigDecimal("20000"),
                VisibilityType.PUBLIC,
                start,
                end,
                Set.of(),
                false,
                0L,
                start.minus(5, ChronoUnit.MINUTES)
        );
        settled.setReservationId("RES-TIMEOUT-1");
        settled.activate(start);
        UUID winnerId = UUID.randomUUID();
        UUID runnerUpId = UUID.randomUUID();
        settled.placeBid(runnerUpId, new BigDecimal("220000"), start.plus(10, ChronoUnit.MINUTES), true);
        settled.placeBid(winnerId, new BigDecimal("250000"), start.plus(20, ChronoUnit.MINUTES), true);
        settled.settle(settledAt, Duration.ofHours(24));

        AuctionEntity entity = mock(AuctionEntity.class);
        when(entity.getId()).thenReturn(settled.getId());
        when(entity.getStatus()).thenReturn(AuctionStatus.SETTLED);
        when(entity.getPaymentStatus()).thenReturn(PaymentStatus.PENDING);
        when(entity.getPaymentDeadlineAt()).thenReturn(settled.getPaymentDeadlineAt());

        when(auctionJpaRepository.findAll()).thenReturn(List.of(entity));
        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        int processed = job.processExpiredSettlements();

        assertThat(processed).isEqualTo(1);
        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.UNPAID);
        assertThat(settled.getPaymentStatus()).isEqualTo(PaymentStatus.TIMEOUT);
        // Không đôn người về nhì
        assertThat(settled.getWinnerId()).isEqualTo(winnerId);

        ArgumentCaptor<AuctionPaymentTimeout> eventCaptor = ArgumentCaptor.forClass(AuctionPaymentTimeout.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(settled.getId().toString()),
                eq(AuctionPaymentTimeout.TYPE),
                eventCaptor.capture()
        );
        assertThat(eventCaptor.getValue().winnerId()).isEqualTo(winnerId);
        assertThat(eventCaptor.getValue().reservationId()).isEqualTo("RES-TIMEOUT-1");
    }

    @Test
    @DisplayName("Should not expire SETTLED auction when paymentDeadlineAt is still in the future")
    void expireSingleAuction_whenBeforeDeadline_returnsFalse() {
        Instant start = dbNow.minus(5, ChronoUnit.HOURS);
        Instant end = dbNow.minus(1, ChronoUnit.HOURS);
        Auction settled = Auction.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                new BigDecimal("200000"),
                new BigDecimal("20000"),
                VisibilityType.PUBLIC,
                start,
                end,
                Set.of(),
                false,
                0L,
                start.minus(5, ChronoUnit.MINUTES)
        );
        settled.activate(start);
        settled.placeBid(UUID.randomUUID(), new BigDecimal("220000"), start.plus(10, ChronoUnit.MINUTES), true);
        settled.settle(end, Duration.ofHours(24)); // deadline = dbNow + 23h

        when(auctionRepository.findById(settled.getId())).thenReturn(Optional.of(settled));

        boolean result = job.expireSingleAuction(settled.getId(), dbNow);

        assertThat(result).isFalse();
        assertThat(settled.getStatus()).isEqualTo(AuctionStatus.SETTLED);
        verify(eventPublisher, never()).publish(any(), any(), any(), any());
    }
}
