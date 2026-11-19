package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.response.InternalDisputeSnapshotResponse;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InternalDisputeResolutionTest {

    @Mock
    private DisputeJpaRepository disputeRepository;

    @Mock
    private OrderRepository orderRepository;

    private DisputeServiceImpl disputeService;

    @BeforeEach
    void setUp() {
        disputeService = new DisputeServiceImpl(disputeRepository, orderRepository, null, null, null);
    }

    @Test
    void getInternalDisputeSnapshot_uuidAndDspCode_shouldReturnSameCanonicalSnapshot() {
        UUID disputeId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        DisputeJpaEntity entity = DisputeJpaEntity.builder()
                .disputeId(disputeId)
                .disputeCode("DSP-A1B2C3D4")
                .buyerId(buyerId.toString())
                .buyerName("Buyer A")
                .sellerId(sellerId.toString())
                .sellerName("Seller B")
                .itemTitle("MacBook Pro M4")
                .reasonTitle("Damaged screen")
                .status("OPEN")
                .build();

        when(disputeRepository.findByDisputeCodeIgnoreCase("dsp-a1b2c3d4")).thenReturn(Optional.of(entity));
        when(disputeRepository.findByDisputeCodeIgnoreCase(disputeId.toString())).thenReturn(Optional.empty());
        when(disputeRepository.findById(disputeId)).thenReturn(Optional.of(entity));

        InternalDisputeSnapshotResponse byCode = disputeService.getInternalDisputeSnapshot("dsp-a1b2c3d4");
        InternalDisputeSnapshotResponse byUuid = disputeService.getInternalDisputeSnapshot(disputeId.toString());

        assertThat(byCode).isEqualTo(byUuid);
        assertThat(byCode.disputeId()).isEqualTo(disputeId);
        assertThat(byCode.disputeCode()).isEqualTo("DSP-A1B2C3D4");
        assertThat(byCode.buyerId()).isEqualTo(buyerId);
        assertThat(byCode.sellerId()).isEqualTo(sellerId);
        assertThat(byCode.hasVerifiedParticipantUuids()).isTrue();
    }

    @Test
    void getInternalDisputeSnapshot_orderLinkedWithLegacySellerString_shouldResolveFromOrder() {
        UUID disputeId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        DisputeJpaEntity entity = DisputeJpaEntity.builder()
                .disputeId(disputeId)
                .disputeCode("DSP-ORD100")
                .orderId(orderId)
                .buyerId(buyerId.toString())
                .buyerName("Real Buyer")
                .sellerId("SLR-UNKNOWN")
                .sellerName("Verified Seller")
                .itemTitle("")
                .reasonTitle("Late delivery")
                .status("OPEN")
                .build();

        Order order = Order.builder()
                .orderId(orderId)
                .userId(buyerId)
                .items(List.of(OrderItem.builder()
                        .orderItemId(UUID.randomUUID())
                        .orderId(orderId)
                        .productId(UUID.randomUUID())
                        .sellerId(sellerId)
                        .productName("Sony Alpha A7C II")
                        .quantity(1)
                        .unitPrice(BigDecimal.TEN)
                        .build()))
                .build();

        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-ORD100")).thenReturn(Optional.of(entity));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));

        InternalDisputeSnapshotResponse snapshot = disputeService.getInternalDisputeSnapshot("DSP-ORD100");
        assertThat(snapshot.buyerId()).isEqualTo(buyerId);
        assertThat(snapshot.sellerId()).isEqualTo(sellerId);
        assertThat(snapshot.itemTitle()).isEqualTo("Sony Alpha A7C II");
        assertThat(snapshot.hasVerifiedParticipantUuids()).isTrue();
    }

    @Test
    void getInternalDisputeSnapshot_legacySeedWithoutUuidOrBrokenOrConflictingRefs_shouldFailClosed422() {
        // Legacy seed DSP-8821 (USR-6f5a / USR-008e, orderId = null)
        DisputeJpaEntity legacy = DisputeJpaEntity.builder()
                .disputeId(UUID.randomUUID())
                .disputeCode("DSP-8821")
                .buyerId("USR-6f5a")
                .sellerId("USR-008e")
                .itemTitle("Legacy item")
                .reasonTitle("Legacy")
                .status("OPEN")
                .build();
        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-8821")).thenReturn(Optional.of(legacy));

        assertThatThrownBy(() -> disputeService.getInternalDisputeSnapshot("DSP-8821"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);

        // Broken orderId reference
        UUID missingOrderId = UUID.randomUUID();
        DisputeJpaEntity brokenOrderDispute = DisputeJpaEntity.builder()
                .disputeId(UUID.randomUUID())
                .disputeCode("DSP-BROKEN")
                .orderId(missingOrderId)
                .buyerId("USR-101")
                .sellerId("SLR-202")
                .itemTitle("Broken")
                .reasonTitle("Broken")
                .status("OPEN")
                .build();
        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-BROKEN")).thenReturn(Optional.of(brokenOrderDispute));
        when(orderRepository.findById(missingOrderId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> disputeService.getInternalDisputeSnapshot("DSP-BROKEN"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);

        // Conflicting buyer UUID vs order userId
        UUID conflictingOrderId = UUID.randomUUID();
        DisputeJpaEntity conflictDispute = DisputeJpaEntity.builder()
                .disputeId(UUID.randomUUID())
                .disputeCode("DSP-CONFLICT")
                .orderId(conflictingOrderId)
                .buyerId(UUID.randomUUID().toString())
                .sellerId(UUID.randomUUID().toString())
                .itemTitle("Conflict")
                .reasonTitle("Conflict")
                .status("OPEN")
                .build();
        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-CONFLICT")).thenReturn(Optional.of(conflictDispute));
        when(orderRepository.findById(conflictingOrderId)).thenReturn(Optional.of(
                Order.builder().orderId(conflictingOrderId).userId(UUID.randomUUID()).build()));

        assertThatThrownBy(() -> disputeService.getInternalDisputeSnapshot("DSP-CONFLICT"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);

        // Same buyer and seller UUID
        UUID sameId = UUID.randomUUID();
        DisputeJpaEntity selfDispute = DisputeJpaEntity.builder()
                .disputeId(UUID.randomUUID())
                .disputeCode("DSP-SELF")
                .buyerId(sameId.toString())
                .sellerId(sameId.toString())
                .itemTitle("Self")
                .reasonTitle("Self")
                .status("OPEN")
                .build();
        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-SELF")).thenReturn(Optional.of(selfDispute));

        assertThatThrownBy(() -> disputeService.getInternalDisputeSnapshot("DSP-SELF"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);
    }

    @Test
    void getInternalDisputeSnapshot_notFound_shouldThrow404() {
        when(disputeRepository.findByDisputeCodeIgnoreCase("DSP-UNKNOWN")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> disputeService.getInternalDisputeSnapshot("DSP-UNKNOWN"))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(CommerceErrorCode.COM_DISPUTE_NOT_FOUND);
    }
}
