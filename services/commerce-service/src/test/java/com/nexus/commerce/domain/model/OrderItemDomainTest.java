package com.nexus.commerce.domain.model;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OrderItemDomainTest {

    @Test
    @DisplayName("create should initialize OrderItem with correct calculated subtotal and discount")
    void create_shouldCalculateCorrectly() {
        UUID orderId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();

        OrderItem item = OrderItem.create(
                orderId,
                productId,
                skuId,
                sellerId,
                "Test Product",
                "SKU-TEST-01",
                "Red Edition",
                "https://image.url/1.png",
                3,
                BigDecimal.valueOf(200000),
                BigDecimal.valueOf(50000)
        );

        assertThat(item.getOrderItemId()).isNotNull();
        assertThat(item.getOrderId()).isEqualTo(orderId);
        assertThat(item.getProductId()).isEqualTo(productId);
        assertThat(item.getSkuId()).isEqualTo(skuId);
        assertThat(item.getSellerId()).isEqualTo(sellerId);
        assertThat(item.getProductName()).isEqualTo("Test Product");
        assertThat(item.getSkuCode()).isEqualTo("SKU-TEST-01");
        assertThat(item.getVariantName()).isEqualTo("Red Edition");
        assertThat(item.getProductImageUrl()).isEqualTo("https://image.url/1.png");
        assertThat(item.getQuantity()).isEqualTo(3);
        assertThat(item.getUnitPrice()).isEqualByComparingTo(BigDecimal.valueOf(200000));
        assertThat(item.getDiscountAmount()).isEqualByComparingTo(BigDecimal.valueOf(50000));
        // Gross: 3 * 200000 = 600000. Subtotal: 600000 - 50000 = 550000.
        assertThat(item.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(550000));
        assertThat(item.getCreatedAt()).isNotNull();
        assertThat(item.getUpdatedAt()).isNotNull();
    }

    @Test
    @DisplayName("create should validate quantity > 0")
    void create_shouldValidateQuantity() {
        assertThatThrownBy(() -> OrderItem.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product",
                "SKU",
                "Variant",
                null,
                0,
                BigDecimal.valueOf(100),
                BigDecimal.ZERO
        )).isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.INVALID_QUANTITY);
    }

    @Test
    @DisplayName("create should validate unitPrice not null or negative")
    void create_shouldValidateUnitPrice() {
        assertThatThrownBy(() -> OrderItem.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product",
                "SKU",
                "Variant",
                null,
                1,
                null,
                BigDecimal.ZERO
        )).isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> OrderItem.create(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product",
                "SKU",
                "Variant",
                null,
                1,
                BigDecimal.valueOf(-10),
                BigDecimal.ZERO
        )).isInstanceOf(IllegalArgumentException.class);
    }
}
