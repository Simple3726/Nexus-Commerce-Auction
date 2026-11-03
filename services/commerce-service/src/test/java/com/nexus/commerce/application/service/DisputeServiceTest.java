package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.ArbitrateDisputeRequest;
import com.nexus.commerce.application.dto.response.DisputeResponse;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DisputeServiceTest {

    @Mock
    private DisputeJpaRepository disputeRepository;

    @InjectMocks
    private DisputeServiceImpl disputeService;

    private DisputeJpaEntity sampleDispute;

    @BeforeEach
    void setUp() {
        sampleDispute = DisputeJpaEntity.builder()
                .disputeId(UUID.randomUUID())
                .disputeCode("DSP-8821")
                .buyerName("Khánh Văn")
                .buyerId("USR-6f5a")
                .buyerTrustScore(94)
                .sellerName("Nexus Audio Lab")
                .sellerId("USR-008e")
                .sellerTrustScore(88)
                .itemTitle("Sony WH-1000XM5")
                .escrowAmount(BigDecimal.valueOf(349))
                .escrowState("locked")
                .priority("high")
                .disputeType("non_delivery")
                .typeBadge("NON-DELIVERY")
                .status("OPEN")
                .reasonTitle("Package Marked Delivered but Not Received")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
    }

    @Test
    void getAllDisputes_returnsList() {
        when(disputeRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(sampleDispute));

        List<DisputeResponse> result = disputeService.getAllDisputes();

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getId()).isEqualTo("DSP-8821");
        assertThat(result.get(0).getBuyer().getName()).isEqualTo("Khánh Văn");
        assertThat(result.get(0).getItem().getEscrowAmount()).isEqualTo("$349.00 USD");
    }

    @Test
    void arbitrateDispute_refundBuyer_updatesStatusAndEscrow() {
        ArbitrateDisputeRequest request = ArbitrateDisputeRequest.builder()
                .disputeId("DSP-8821")
                .resolutionType("refund_buyer")
                .trustPenalty(15)
                .adminNotes("Courier GPS mismatch verified.")
                .build();

        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-8821")).thenReturn(Optional.of(sampleDispute));
        when(disputeRepository.save(any(DisputeJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeResponse result = disputeService.arbitrateDispute(request);

        assertThat(result.getId()).isEqualTo("DSP-8821");
        assertThat(result.getStatus()).isEqualTo("RESOLVED");
        assertThat(result.getResolutionType()).isEqualTo("refund_buyer");
        assertThat(result.getItem().getEscrowState()).isEqualTo("refunded");
        assertThat(result.getTrustPenalty()).isEqualTo("15");
        assertThat(result.getAdminNotes()).isEqualTo("Courier GPS mismatch verified.");
    }

    @Test
    void arbitrateDispute_releaseSeller_updatesEscrowToReleased() {
        ArbitrateDisputeRequest request = ArbitrateDisputeRequest.builder()
                .disputeId("DSP-8821")
                .resolutionType("release_seller")
                .trustPenalty(0)
                .adminNotes("Proof of delivery confirmed.")
                .build();

        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-8821")).thenReturn(Optional.of(sampleDispute));
        when(disputeRepository.save(any(DisputeJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeResponse result = disputeService.arbitrateDispute(request);

        assertThat(result.getStatus()).isEqualTo("RESOLVED");
        assertThat(result.getResolutionType()).isEqualTo("release_seller");
        assertThat(result.getItem().getEscrowState()).isEqualTo("released");
    }
}

