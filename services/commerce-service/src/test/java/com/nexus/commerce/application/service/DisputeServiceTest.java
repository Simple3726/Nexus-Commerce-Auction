package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.ArbitrateDisputeRequest;
import com.nexus.commerce.application.dto.response.DisputeResponse;
import com.nexus.commerce.application.port.out.UserWalletClientPort;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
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
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DisputeServiceTest {

    @Mock
    private DisputeJpaRepository disputeRepository;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private OrderStatusHistoryRepository orderStatusHistoryRepository;

    @Mock
    private UserWalletClientPort userWalletClientPort;

    @Mock
    private OrderApplicationService orderApplicationService;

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
        assertThat(result.get(0).getItem().getEscrowAmount()).isEqualTo("349 VND");
    }

    @Test
    void getAllDisputes_excludesDemoSeedDisputes() {
        DisputeJpaEntity demoSeed = DisputeJpaEntity.builder()
                .disputeId(UUID.randomUUID())
                .disputeCode("DSP-8821")
                .buyerName("Khánh Văn")
                .sellerName("Nexus Audio Lab")
                .itemTitle("Sony WH-1000XM5")
                .escrowAmount(BigDecimal.valueOf(8490000))
                .reasonTitle("Demo seed")
                .isDemoSeed(true)
                .build();
        DisputeJpaEntity liveDispute = DisputeJpaEntity.builder()
                .disputeId(UUID.randomUUID())
                .disputeCode("DSP-LIVE01")
                .buyerName("Nguyễn Văn A")
                .sellerName("Cửa hàng Nexus")
                .itemTitle("Máy ảnh Sony A7 IV")
                .escrowAmount(BigDecimal.valueOf(3500000))
                .reasonTitle("Yêu cầu hoàn tiền")
                .isDemoSeed(false)
                .build();

        when(disputeRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(demoSeed, liveDispute));

        List<DisputeResponse> result = disputeService.getAllDisputes();

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getId()).isEqualTo("DSP-LIVE01");
        assertThat(result.get(0).getItem().getEscrowAmount()).isEqualTo("3.500.000 VND");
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

    @Test
    void arbitrateDispute_refundBuyer_withOrder_triggersOrderRefund() {
        UUID orderId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        sampleDispute.setOrderId(orderId);

        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-1001")
                .userId(buyerId)
                .status(OrderStatus.DELIVERED)
                .totalAmount(BigDecimal.valueOf(349))
                .statusLockedByAdmin(true)
                .build();

        ArbitrateDisputeRequest request = ArbitrateDisputeRequest.builder()
                .disputeId("DSP-8821")
                .resolutionType("refund_buyer")
                .trustPenalty(10)
                .adminNotes("Refund buyer arbitration decision")
                .build();

        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-8821")).thenReturn(Optional.of(sampleDispute));
        when(disputeRepository.save(any(DisputeJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeResponse result = disputeService.arbitrateDispute(request);

        assertThat(result.getStatus()).isEqualTo("RESOLVED");
        assertThat(order.getStatus()).isEqualTo(OrderStatus.REFUNDED);
        assertThat(order.isStatusLockedByAdmin()).isFalse();
        verify(orderApplicationService).refundOrderToBuyer(any(Order.class), eq("Refund buyer arbitration decision"));
    }

    @Test
    void arbitrateDispute_releaseSeller_withOrder_triggersSellerDisbursement() {
        UUID orderId = UUID.randomUUID();
        sampleDispute.setOrderId(orderId);

        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-1002")
                .status(OrderStatus.PROCESSING)
                .totalAmount(BigDecimal.valueOf(349))
                .statusLockedByAdmin(true)
                .build();

        ArbitrateDisputeRequest request = ArbitrateDisputeRequest.builder()
                .disputeId("DSP-8821")
                .resolutionType("release_seller")
                .trustPenalty(0)
                .adminNotes("Release to seller")
                .build();

        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-8821")).thenReturn(Optional.of(sampleDispute));
        when(disputeRepository.save(any(DisputeJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeResponse result = disputeService.arbitrateDispute(request);

        assertThat(result.getStatus()).isEqualTo("RESOLVED");
        assertThat(order.getStatus()).isEqualTo(OrderStatus.DELIVERED);
        assertThat(order.isStatusLockedByAdmin()).isFalse();
        verify(orderApplicationService).disburseOrderToSeller(any(Order.class));
    }

    @Test
    void arbitrateDispute_refundBuyer_standaloneUuid_callsUserWalletClient() {
        UUID buyerUuid = UUID.randomUUID();
        sampleDispute.setOrderId(null);
        sampleDispute.setBuyerId(buyerUuid.toString());
        sampleDispute.setEscrowAmount(BigDecimal.valueOf(500000));

        ArbitrateDisputeRequest request = ArbitrateDisputeRequest.builder()
                .disputeId("DSP-8821")
                .resolutionType("refund_buyer")
                .adminNotes("Direct wallet refund")
                .build();

        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-8821")).thenReturn(Optional.of(sampleDispute));
        when(disputeRepository.save(any(DisputeJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeResponse result = disputeService.arbitrateDispute(request);

        assertThat(result.getStatus()).isEqualTo("RESOLVED");
        verify(userWalletClientPort).refundBuyer(eq(buyerUuid), eq(BigDecimal.valueOf(500000)), eq("DSP-8821"), anyString());
    }
}

