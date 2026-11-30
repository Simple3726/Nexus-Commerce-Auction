package com.nexus.user.application.service;

import com.nexus.user.application.dto.request.CreateTicketRequest;
import com.nexus.user.application.dto.request.AuctionIncidentRequest;
import com.nexus.user.application.dto.response.TicketResponse;
import com.nexus.user.infrastructure.persistence.SupportTicketJpaEntity;
import com.nexus.user.infrastructure.persistence.SupportTicketJpaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SupportTicketServiceTest {

    @Mock
    private SupportTicketJpaRepository ticketRepository;

    @InjectMocks
    private SupportTicketServiceImpl supportTicketService;

    private SupportTicketJpaEntity sampleTicket;

    @Test
    void incidentRetriesReuseTheSameTicketAndKeepTheAuthenticatedReporter() {
        UUID auctionId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        var request = new AuctionIncidentRequest(UUID.randomUUID(), AuctionIncidentRequest.Type.SECURITY,
                AuctionIncidentRequest.Priority.HIGH, "Suspicious bids", "Review the bids in this lot.");
        when(ticketRepository.findByTicketNumberIgnoreCase(anyString()))
                .thenReturn(Optional.empty()).thenAnswer(invocation -> Optional.of(sampleTicket));
        when(ticketRepository.save(any(SupportTicketJpaEntity.class))).thenAnswer(invocation -> {
            sampleTicket = invocation.getArgument(0);
            sampleTicket.setTicketId(UUID.randomUUID());
            return sampleTicket;
        });

        TicketResponse first = supportTicketService.reportAuctionIncident(adminId, auctionId, request);
        TicketResponse replay = supportTicketService.reportAuctionIncident(adminId, auctionId, request);

        assertThat(replay.getTicketNumber()).isEqualTo(first.getTicketNumber());
        assertThat(first.getAuctionId()).isEqualTo(auctionId);
        assertThat(first.getUserId()).isEqualTo(adminId);
        verify(ticketRepository, times(2)).lockAuctionIncident(first.getTicketNumber());
        verify(ticketRepository).save(any(SupportTicketJpaEntity.class));
    }

    @BeforeEach
    void setUp() {
        sampleTicket = SupportTicketJpaEntity.builder()
                .ticketId(UUID.randomUUID())
                .ticketNumber("TCK-1001")
                .subject("Suspicious Bid Sniping")
                .category("ACCOUNT_SECURITY")
                .priority("HIGH")
                .status("OPEN")
                .assignedTo("Marcus Kane")
                .userName("Văn Khánh")
                .userEmail("khanh.van@nexus.com")
                .description("Investigate multiple rapid bids.")
                .attachments("[]")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
    }

    @Test
    void getAllTickets_returnsList() {
        when(ticketRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(sampleTicket));

        List<TicketResponse> result = supportTicketService.getAllTickets();

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getTicketNumber()).isEqualTo("TCK-1001");
        assertThat(result.get(0).getSubject()).isEqualTo("Suspicious Bid Sniping");
        assertThat(result.get(0).getUser().getName()).isEqualTo("Văn Khánh");
    }

    @Test
    void createTicket_success() {
        CreateTicketRequest request = CreateTicketRequest.builder()
                .subject("Billing Issue with Voucher")
                .priority("MEDIUM")
                .category("BILLING_ESCROW")
                .description("Voucher was not applied.")
                .user(CreateTicketRequest.UserInfo.builder().name("Buyer A").email("buyer@test.com").build())
                .build();

        when(ticketRepository.save(any(SupportTicketJpaEntity.class))).thenAnswer(invocation -> {
            SupportTicketJpaEntity entity = invocation.getArgument(0);
            entity.setTicketId(UUID.randomUUID());
            entity.setCreatedAt(Instant.now());
            entity.setUpdatedAt(Instant.now());
            return entity;
        });

        TicketResponse result = supportTicketService.createTicket(request);

        assertThat(result.getSubject()).isEqualTo("Billing Issue with Voucher");
        assertThat(result.getStatus()).isEqualTo("OPEN");
        assertThat(result.getTicketNumber()).startsWith("TCK-");
    }

    @Test
    void updateTicketStatus_success() {
        when(ticketRepository.findByTicketNumberIgnoreCase("TCK-1001")).thenReturn(Optional.of(sampleTicket));
        when(ticketRepository.save(any(SupportTicketJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        TicketResponse result = supportTicketService.updateTicketStatus("TCK-1001", "RESOLVED");

        assertThat(result.getStatus()).isEqualTo("RESOLVED");
    }
}

