package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.port.out.AuctionDepositRepository;
import com.nexus.auction.application.service.AuctionInboxEventService;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.infrastructure.persistence.repository.AuctionJpaRepository;
import com.nexus.auction.infrastructure.persistence.repository.BidJpaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InternalAuctionEventControllerTest {

    @Mock
    private AuctionInboxEventService inboxEventService;

    @Mock
    private AuctionDepositRepository depositRepository;

    @Mock
    private AuctionJpaRepository auctionJpaRepository;

    @Mock
    private BidJpaRepository bidJpaRepository;

    private InternalAuctionEventController controller;

    @BeforeEach
    void setUp() {
        controller = new InternalAuctionEventController(
                inboxEventService,
                "nexus-internal-secret-token",
                depositRepository
        );
        ReflectionTestUtils.setField(controller, "auctionJpaRepository", auctionJpaRepository);
        ReflectionTestUtils.setField(controller, "bidJpaRepository", bidJpaRepository);
    }

    @Test
    void getUserAuctionStats_rejectsInvalidTokenWith401() {
        UUID userId = UUID.randomUUID();
        var response = controller.getUserAuctionStats("wrong-token", userId);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        verifyNoInteractions(auctionJpaRepository, bidJpaRepository);
    }

    @Test
    void getUserAuctionStats_returnsOnlyFinalizedWinsAndDistinctParticipations() {
        UUID userId = UUID.randomUUID();
        when(auctionJpaRepository.countByWinnerIdAndStatusIn(
                userId,
                List.of(AuctionStatus.SETTLED, AuctionStatus.COMPLETED)))
                .thenReturn(2L);
        when(bidJpaRepository.countDistinctAuctionsByBidderId(userId)).thenReturn(5L);

        var response = controller.getUserAuctionStats("nexus-internal-secret-token", userId);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.get("userId")).isEqualTo(userId.toString());
        assertThat(body.get("auctionsWon")).isEqualTo(2L);
        assertThat(body.get("totalAuctionsJoined")).isEqualTo(5L);
    }
}
