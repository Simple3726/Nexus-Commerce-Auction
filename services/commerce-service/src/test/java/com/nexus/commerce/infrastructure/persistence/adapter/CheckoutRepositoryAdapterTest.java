package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.Checkout;
import com.nexus.commerce.domain.model.CheckoutItem;
import com.nexus.commerce.domain.model.CheckoutStatus;
import com.nexus.commerce.infrastructure.persistence.entity.CheckoutItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CheckoutJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.CheckoutSpringDataRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CheckoutRepositoryAdapterTest {

    @Mock
    private CheckoutSpringDataRepository checkoutRepository;

    @InjectMocks
    private CheckoutRepositoryAdapter adapter;

    private UUID checkoutId;
    private UUID cartId;
    private UUID userId;

    @BeforeEach
    void setUp() {
        checkoutId = UUID.randomUUID();
        cartId = UUID.randomUUID();
        userId = UUID.randomUUID();
    }

    @Test
    @DisplayName("save should convert domain Checkout to JPA Entity and persist items")
    void save_shouldPersistCheckoutAndItems() {
        CheckoutItem item = CheckoutItem.builder()
                .checkoutItemId(UUID.randomUUID())
                .checkoutId(checkoutId)
                .productId(UUID.randomUUID())
                .skuId(UUID.randomUUID())
                .sellerId(UUID.randomUUID())
                .productName("Gold Watch")
                .skuCode("GW-01")
                .variantName("Gold Edition")
                .quantity(1)
                .unitPrice(BigDecimal.valueOf(500000))
                .subtotal(BigDecimal.valueOf(500000))
                .build();

        Checkout domainCheckout = Checkout.builder()
                .checkoutId(checkoutId)
                .cartId(cartId)
                .userId(userId)
                .idempotencyKey("idemp-test-1")
                .status(CheckoutStatus.STARTED)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(500000))
                .totalAmount(BigDecimal.valueOf(500000))
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .items(List.of(item))
                .build();

        when(checkoutRepository.findById(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepository.save(any(CheckoutJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Checkout saved = adapter.save(domainCheckout);

        assertThat(saved).isNotNull();
        assertThat(saved.getCheckoutId()).isEqualTo(checkoutId);
        assertThat(saved.getStatus()).isEqualTo(CheckoutStatus.STARTED);
        assertThat(saved.getItems()).hasSize(1);
        assertThat(saved.getItems().get(0).getProductName()).isEqualTo("Gold Watch");

        ArgumentCaptor<CheckoutJpaEntity> captor = ArgumentCaptor.forClass(CheckoutJpaEntity.class);
        verify(checkoutRepository).save(captor.capture());
        CheckoutJpaEntity captured = captor.getValue();
        assertThat(captured.getCheckoutId()).isEqualTo(checkoutId);
        assertThat(captured.getItems()).hasSize(1);
        assertThat(captured.getItems().get(0).getCheckout()).isEqualTo(captured);
    }

    @Test
    @DisplayName("findById should convert CheckoutJpaEntity to Domain Checkout")
    void findById_shouldMapCorrectly() {
        CheckoutJpaEntity entity = CheckoutJpaEntity.builder()
                .checkoutId(checkoutId)
                .cartId(cartId)
                .userId(userId)
                .idempotencyKey("idemp-find-1")
                .status(CheckoutStatus.STARTED)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(200000))
                .totalAmount(BigDecimal.valueOf(200000))
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .items(new ArrayList<>())
                .build();

        when(checkoutRepository.findById(checkoutId)).thenReturn(Optional.of(entity));

        Optional<Checkout> result = adapter.findById(checkoutId);

        assertThat(result).isPresent();
        assertThat(result.get().getCheckoutId()).isEqualTo(checkoutId);
        assertThat(result.get().getStatus()).isEqualTo(CheckoutStatus.STARTED);
    }

    @Test
    @DisplayName("findByIdWithLock should convert CheckoutJpaEntity to Domain Checkout")
    void findByIdWithLock_shouldMapCorrectly() {
        CheckoutJpaEntity entity = CheckoutJpaEntity.builder()
                .checkoutId(checkoutId)
                .cartId(cartId)
                .userId(userId)
                .status(CheckoutStatus.STARTED)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(200000))
                .totalAmount(BigDecimal.valueOf(200000))
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .items(new ArrayList<>())
                .build();

        when(checkoutRepository.findByIdWithLock(checkoutId)).thenReturn(Optional.of(entity));

        Optional<Checkout> result = adapter.findByIdWithLock(checkoutId);

        assertThat(result).isPresent();
        assertThat(result.get().getCheckoutId()).isEqualTo(checkoutId);
        assertThat(result.get().getStatus()).isEqualTo(CheckoutStatus.STARTED);
    }

    @Test
    @DisplayName("findOpenByCartId should query STARTED and CONFIRMED statuses")
    void findOpenByCartId_shouldQueryCorrectStatuses() {
        when(checkoutRepository.findByCartIdAndStatusInOrderByCreatedAtDesc(eq(cartId), any())).thenReturn(List.of());

        Optional<Checkout> result = adapter.findOpenByCartId(cartId);

        assertThat(result).isEmpty();
        verify(checkoutRepository).findByCartIdAndStatusInOrderByCreatedAtDesc(eq(cartId), eq(List.of(CheckoutStatus.STARTED, CheckoutStatus.CONFIRMED)));
    }

    @Test
    @DisplayName("findByIdempotencyKey should return mapped domain checkout")
    void findByIdempotencyKey_shouldQueryRepository() {
        CheckoutJpaEntity entity = CheckoutJpaEntity.builder()
                .checkoutId(checkoutId)
                .cartId(cartId)
                .userId(userId)
                .idempotencyKey("idemp-key-abc")
                .status(CheckoutStatus.CONFIRMED)
                .currency("VND")
                .subtotal(BigDecimal.TEN)
                .totalAmount(BigDecimal.TEN)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .items(new ArrayList<>())
                .build();

        when(checkoutRepository.findByIdempotencyKey("idemp-key-abc")).thenReturn(Optional.of(entity));

        Optional<Checkout> result = adapter.findByIdempotencyKey("idemp-key-abc");

        assertThat(result).isPresent();
        assertThat(result.get().getIdempotencyKey()).isEqualTo("idemp-key-abc");
        assertThat(result.get().getStatus()).isEqualTo(CheckoutStatus.CONFIRMED);
    }

    @Test
    @DisplayName("markExpiredIfOpen should delegate to repository")
    void markExpiredIfOpen_shouldDelegate() {
        when(checkoutRepository.markExpiredIfOpenAndPastDeadline(eq(checkoutId), eq(CheckoutStatus.EXPIRED), any(), any()))
                .thenReturn(1);

        boolean result = adapter.markExpiredIfOpen(checkoutId, Instant.now());

        assertThat(result).isTrue();
        verify(checkoutRepository).markExpiredIfOpenAndPastDeadline(eq(checkoutId), eq(CheckoutStatus.EXPIRED), any(), any());
    }

    @Test
    @DisplayName("save should persist and map shippingQuoteId, carrierCost, and availableShippingQuotes")
    void save_shouldPersistShippingSnapshotFields() {
        Checkout domainCheckout = Checkout.builder()
                .checkoutId(checkoutId)
                .cartId(cartId)
                .userId(userId)
                .idempotencyKey("idemp-ship-adapter")
                .status(CheckoutStatus.CONFIRMED)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(300000))
                .shippingFee(BigDecimal.valueOf(25000))
                .carrierCost(BigDecimal.valueOf(25000))
                .shippingQuoteId("QUOTE-SNAP-01")
                .carrierCode("GHN")
                .carrierServiceCode("STANDARD")
                .availableShippingQuotes("[{\"quoteId\":\"QUOTE-SNAP-01\"}]")
                .shippingAddress("{\"street\":\"123 Lê Lợi\"}")
                .totalAmount(BigDecimal.valueOf(325000))
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .items(new ArrayList<>())
                .build();

        when(checkoutRepository.findById(checkoutId)).thenReturn(Optional.empty());
        when(checkoutRepository.save(any(CheckoutJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Checkout saved = adapter.save(domainCheckout);

        assertThat(saved).isNotNull();
        assertThat(saved.getShippingQuoteId()).isEqualTo("QUOTE-SNAP-01");
        assertThat(saved.getCarrierCode()).isEqualTo("GHN");
        assertThat(saved.getCarrierServiceCode()).isEqualTo("STANDARD");
        assertThat(saved.getCarrierCost()).isEqualByComparingTo(BigDecimal.valueOf(25000));
        assertThat(saved.getAvailableShippingQuotes()).isEqualTo("[{\"quoteId\":\"QUOTE-SNAP-01\"}]");
    }
}

