package com.nexus.commerce.domain.model;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class OrderStatusPolicyTest {

    @Test
    @DisplayName("Seller can confirm a PAID order")
    void sellerCanConfirmPaidOrder() {
        assertThat(OrderStatusPolicy.canSellerTransition(OrderStatus.PAID, OrderStatus.CONFIRMED)).isTrue();
    }

    @Test
    @DisplayName("Seller can cancel a PAID or CONFIRMED order")
    void sellerCanCancelOrderBeforeShipment() {
        assertThat(OrderStatusPolicy.canSellerTransition(OrderStatus.PAID, OrderStatus.CANCELLED)).isTrue();
        assertThat(OrderStatusPolicy.canSellerTransition(OrderStatus.CONFIRMED, OrderStatus.CANCELLED)).isTrue();
    }

    @Test
    @DisplayName("Seller cannot transition directly to SHIPPED or DELIVERED")
    void sellerCannotSetShippedOrDeliveredDirectly() {
        assertThat(OrderStatusPolicy.canSellerTransition(OrderStatus.PAID, OrderStatus.SHIPPED)).isFalse();
        assertThat(OrderStatusPolicy.canSellerTransition(OrderStatus.CONFIRMED, OrderStatus.SHIPPED)).isFalse();
        assertThat(OrderStatusPolicy.canSellerTransition(OrderStatus.PROCESSING, OrderStatus.DELIVERED)).isFalse();
    }

    @Test
    @DisplayName("Seller cannot transition backwards from terminal statuses")
    void sellerCannotRevertTerminalStatus() {
        assertThat(OrderStatusPolicy.canSellerTransition(OrderStatus.CANCELLED, OrderStatus.PAID)).isFalse();
        assertThat(OrderStatusPolicy.canSellerTransition(OrderStatus.DELIVERED, OrderStatus.PROCESSING)).isFalse();
        assertThat(OrderStatusPolicy.canSellerTransition(OrderStatus.REFUNDED, OrderStatus.PAID)).isFalse();
    }

    @Test
    @DisplayName("Admin can transition to any valid status")
    void adminCanTransitionToAnyStatus() {
        for (OrderStatus target : OrderStatus.values()) {
            assertThat(OrderStatusPolicy.canAdminTransition(OrderStatus.PROCESSING, target)).isTrue();
            assertThat(OrderStatusPolicy.canAdminTransition(OrderStatus.CANCELLED, target)).isTrue();
            assertThat(OrderStatusPolicy.canAdminTransition(OrderStatus.DELIVERED, target)).isTrue();
        }
    }

    @Test
    @DisplayName("All OrderStatus values have non-empty Vietnamese labels")
    void allStatusesHaveVietnameseLabels() {
        for (OrderStatus status : OrderStatus.values()) {
            assertThat(status.getLabelVi()).isNotBlank();
        }
        assertThat(OrderStatus.PAID.getLabelVi()).isEqualTo("Đã thanh toán – chờ xác nhận");
        assertThat(OrderStatus.CONFIRMED.getLabelVi()).isEqualTo("Đã xác nhận – chờ tạo vận đơn");
        assertThat(OrderStatus.PROCESSING.getLabelVi()).isEqualTo("Đang chuẩn bị hàng – chờ GHN lấy");
        assertThat(OrderStatus.SHIPPED.getLabelVi()).isEqualTo("Đang giao hàng");
        assertThat(OrderStatus.DELIVERED.getLabelVi()).isEqualTo("Đã giao thành công");
        assertThat(OrderStatus.CANCELLED.getLabelVi()).isEqualTo("Đã hủy");
        assertThat(OrderStatus.REFUNDED.getLabelVi()).isEqualTo("Đã hoàn tiền");
    }
}

