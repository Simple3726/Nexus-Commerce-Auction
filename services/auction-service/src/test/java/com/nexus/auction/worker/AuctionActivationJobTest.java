package com.nexus.auction.worker;

import com.nexus.auction.application.dto.AuctionRealtimeUpdate;
import com.nexus.auction.application.port.out.ActivationEligibilityPort;
import com.nexus.auction.application.port.out.ActivationEligibilityPort.EligibilityResult;
import com.nexus.auction.application.port.out.AuctionRealtimePublisher;
import com.nexus.auction.application.port.out.AuctionRepository;
import com.nexus.auction.application.port.out.AuctionRoomCache;
import com.nexus.auction.application.port.out.DomainEventPublisher;
import com.nexus.auction.domain.event.AuctionCancelled;
import com.nexus.auction.domain.event.AuctionStarted;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import java.math.BigDecimal;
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
class AuctionActivationJobTest {

    @Mock
    private AuctionJpaRepository auctionJpaRepository;

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private ActivationEligibilityPort eligibilityPort;

    @Mock
    private DomainEventPublisher eventPublisher;

    @Mock
    private DatabaseTimeProvider timeProvider;

    @Mock
    private TransactionTemplate transactionTemplate;

    @Mock
    private AuctionRealtimePublisher realtimePublisher;

    @Mock
    private AuctionRoomCache roomCache;

    private AuctionActivationJob job;
    private Instant dbNow;

    @BeforeEach
    void setUp() {
        dbNow = Instant.parse("2026-11-10T10:00:00Z");
        lenient().when(timeProvider.now()).thenReturn(dbNow);
        lenient().when(transactionTemplate.execute(any())).thenAnswer(invocation -> {
            TransactionCallback<?> callback = invocation.getArgument(0);
            TransactionStatus status = new SimpleTransactionStatus();
            return callback.doInTransaction(status);
        });

        job = new AuctionActivationJob(
                auctionJpaRepository,
                auctionRepository,
                eligibilityPort,
                eventPublisher,
                timeProvider,
                transactionTemplate
        );
        job.setRealtimePublisher(realtimePublisher);
        job.setRoomCache(roomCache);
    }

    @Test
    @DisplayName("Should activate SCHEDULED auction when eligible and publish auction.started.v1")
    void activateDueAuctions_whenEligible_transitionsToActiveAndPublishesStartedEvent() {
        Auction scheduled = createScheduledAuction();
        AuctionEntity entity = mock(AuctionEntity.class);
        when(entity.getId()).thenReturn(scheduled.getId());

        when(auctionJpaRepository.findByStatusAndStartTimeLessThanEqual(AuctionStatus.SCHEDULED, dbNow))
                .thenReturn(List.of(entity));
        when(auctionRepository.findById(scheduled.getId())).thenReturn(Optional.of(scheduled));
        when(eligibilityPort.checkEligibility(scheduled)).thenReturn(EligibilityResult.ok());
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        int count = job.activateDueAuctions();

        assertThat(count).isEqualTo(1);
        assertThat(scheduled.getStatus()).isEqualTo(AuctionStatus.ACTIVE);

        ArgumentCaptor<AuctionStarted> eventCaptor = ArgumentCaptor.forClass(AuctionStarted.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(scheduled.getId().toString()),
                eq(AuctionStarted.TYPE),
                eventCaptor.capture()
        );
        assertThat(eventCaptor.getValue().auctionId()).isEqualTo(scheduled.getId());

        verify(roomCache).evict(scheduled.getId());
        ArgumentCaptor<AuctionRealtimeUpdate> wsCaptor = ArgumentCaptor.forClass(AuctionRealtimeUpdate.class);
        verify(realtimePublisher).publishAuctionUpdate(wsCaptor.capture());
        assertThat(wsCaptor.getValue().type()).isEqualTo("AUCTION_STARTED");
        assertThat(wsCaptor.getValue().status()).isEqualTo("ACTIVE");
        assertThat(wsCaptor.getValue().auctionId()).isEqualTo(scheduled.getId());
        assertThat(wsCaptor.getValue().endsInSeconds()).isPositive();
    }

    @Test
    @DisplayName("SRS 3.5.1.5: Should auto-cancel SCHEDULED auction with full audit when SKU/Seller is ineligible at activation")
    void activateDueAuctions_whenIneligible_autoCancelsWithAuditAndPublishesCancelledEvent() {
        Auction scheduled = createScheduledAuction();
        scheduled.setReservationId("RES-123");
        AuctionEntity entity = mock(AuctionEntity.class);
        when(entity.getId()).thenReturn(scheduled.getId());

        when(auctionJpaRepository.findByStatusAndStartTimeLessThanEqual(AuctionStatus.SCHEDULED, dbNow))
                .thenReturn(List.of(entity));
        when(auctionRepository.findById(scheduled.getId())).thenReturn(Optional.of(scheduled));
        when(eligibilityPort.checkEligibility(scheduled))
                .thenReturn(EligibilityResult.ineligible("SKU đã bị khóa trên Catalog"));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        int count = job.activateDueAuctions();

        assertThat(count).isEqualTo(1);
        assertThat(scheduled.getStatus()).isEqualTo(AuctionStatus.CANCELLED);
        assertThat(scheduled.getCancelledAt()).isEqualTo(dbNow);
        assertThat(scheduled.getCancelledBy()).isEqualTo(scheduled.getSellerId());
        assertThat(scheduled.getCancelledByAdmin()).isTrue();
        assertThat(scheduled.getCancelReason()).contains("SRS 3.5.1.5");

        ArgumentCaptor<AuctionCancelled> eventCaptor = ArgumentCaptor.forClass(AuctionCancelled.class);
        verify(eventPublisher).publish(
                eq("AUCTION"),
                eq(scheduled.getId().toString()),
                eq(AuctionCancelled.TYPE),
                eventCaptor.capture()
        );
        assertThat(eventCaptor.getValue().reservationId()).isEqualTo("RES-123");
        assertThat(eventCaptor.getValue().previousStatus()).isEqualTo(AuctionStatus.SCHEDULED);

        verify(roomCache).evict(scheduled.getId());
        ArgumentCaptor<AuctionRealtimeUpdate> wsCaptor = ArgumentCaptor.forClass(AuctionRealtimeUpdate.class);
        verify(realtimePublisher).publishAuctionUpdate(wsCaptor.capture());
        assertThat(wsCaptor.getValue().type()).isEqualTo("AUCTION_CANCELLED");
        assertThat(wsCaptor.getValue().status()).isEqualTo("CANCELLED");
        assertThat(wsCaptor.getValue().endsInSeconds()).isZero();
    }

    @Test
    @DisplayName("Should handle OptimisticLockingFailureException gracefully when concurrent instance activates first")
    void processSingleAuction_whenOptimisticLockConflict_returnsFalse() {
        Auction scheduled = createScheduledAuction();
        when(auctionRepository.findById(scheduled.getId())).thenReturn(Optional.of(scheduled));
        when(eligibilityPort.checkEligibility(scheduled)).thenReturn(EligibilityResult.ok());
        when(auctionRepository.save(any(Auction.class)))
                .thenThrow(new OptimisticLockingFailureException("CAS conflict"));

        boolean result = job.processSingleAuction(scheduled.getId(), dbNow);

        assertThat(result).isFalse();
        verify(eventPublisher, never()).publish(any(), any(), any(), any());
        verify(roomCache, never()).evict(any());
        verify(realtimePublisher, never()).publishAuctionUpdate(any());
    }

    private Auction createScheduledAuction() {
        Instant start = dbNow.minus(1, ChronoUnit.MINUTES);
        Instant end = start.plus(2, ChronoUnit.HOURS);
        return Auction.create(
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
                start.minus(10, ChronoUnit.MINUTES)
        );
    }
}
