package com.nexus.commerce.infrastructure.persistence.entity;

import com.nexus.commerce.domain.model.CheckoutStatus;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class CheckoutJpaMappingTest {

    @Test
    @DisplayName("CheckoutJpaEntity should initialize with correct fields and manage items bidirectionally")
    void checkoutJpaEntity_shouldHandleItemsCorrectly() {
        UUID checkoutId = UUID.randomUUID();
        UUID cartId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        CheckoutJpaEntity checkout = CheckoutJpaEntity.builder()
                .checkoutId(checkoutId)
                .cartId(cartId)
                .userId(userId)
                .idempotencyKey("idemp-entity-1")
                .status(CheckoutStatus.STARTED)
                .currency("VND")
                .subtotal(BigDecimal.valueOf(100000))
                .taxAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.valueOf(30000))
                .totalAmount(BigDecimal.valueOf(130000))
                .shippingAddress("{\"recipientName\":\"John\"}")
                .carrierCode("GHN")
                .carrierServiceCode("standard")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        CheckoutItemJpaEntity item = CheckoutItemJpaEntity.builder()
                .checkoutItemId(UUID.randomUUID())
                .productId(UUID.randomUUID())
                .skuId(UUID.randomUUID())
                .sellerId(UUID.randomUUID())
                .productName("Item 1")
                .skuCode("SKU-1")
                .variantName("Default")
                .quantity(1)
                .unitPrice(BigDecimal.valueOf(100000))
                .subtotal(BigDecimal.valueOf(100000))
                .build();

        checkout.addItem(item);

        assertThat(checkout.getItems()).hasSize(1);
        assertThat(item.getCheckout()).isEqualTo(checkout);
        assertThat(checkout.getCurrency()).isEqualTo("VND");
        assertThat(checkout.getStatus()).isEqualTo(CheckoutStatus.STARTED);
    }

    @Test
    @DisplayName("OrderItemJpaEntity should map to OrderJpaEntity bidirectionally")
    void orderItemJpaEntity_shouldHandleOrderCorrectly() {
        OrderJpaEntity order = OrderJpaEntity.builder()
                .orderId(UUID.randomUUID())
                .orderNumber("ORD-999")
                .idempotencyKey("idemp-ord-999")
                .source("CART")
                .userId(UUID.randomUUID())
                .status("PENDING_PAYMENT")
                .currency("VND")
                .subtotal(BigDecimal.valueOf(200000))
                .taxAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.ZERO)
                .totalAmount(BigDecimal.valueOf(200000))
                .version(0)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        OrderItemJpaEntity item = OrderItemJpaEntity.builder()
                .orderItemId(UUID.randomUUID())
                .productId(UUID.randomUUID())
                .skuId(UUID.randomUUID())
                .sellerId(UUID.randomUUID())
                .productName("Sample Product")
                .skuCode("SKU-SMP")
                .variantName("Standard")
                .quantity(2)
                .unitPrice(BigDecimal.valueOf(100000))
                .discountAmount(BigDecimal.ZERO)
                .subtotal(BigDecimal.valueOf(200000))
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        order.addItem(item);

        assertThat(order.getItems()).hasSize(1);
        assertThat(item.getOrder()).isEqualTo(order);
    }
}

