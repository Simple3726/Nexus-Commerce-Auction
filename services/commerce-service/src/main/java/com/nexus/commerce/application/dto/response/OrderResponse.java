package com.nexus.commerce.application.dto.response;

import com.nexus.commerce.domain.model.OrderStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record OrderResponse(
        UUID orderId,
        String orderNumber,
        UUID checkoutId,
        UUID userId,
        String source,
        OrderStatus status,
        String currency,
        BigDecimal subtotal,
        BigDecimal taxAmount,
        BigDecimal discountAmount,
        BigDecimal shippingFee,
        BigDecimal totalAmount,
        String shippingAddress,
        List<OrderItemResponse> items,
        Instant paymentDeadlineAt,
        Instant paidAt,
        Instant cancelledAt,
        String cancelReason,
        Instant createdAt,
        Instant updatedAt,
        String paymentUrl
) {
    public OrderResponse(
            UUID orderId,
            String orderNumber,
            UUID checkoutId,
            UUID userId,
            String source,
            OrderStatus status,
            String currency,
            BigDecimal subtotal,
            BigDecimal taxAmount,
            BigDecimal discountAmount,
            BigDecimal shippingFee,
            BigDecimal totalAmount,
            String shippingAddress,
            List<OrderItemResponse> items,
            Instant paymentDeadlineAt,
            Instant paidAt,
            Instant cancelledAt,
            String cancelReason,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(orderId, orderNumber, checkoutId, userId, source, status, currency, subtotal, taxAmount, discountAmount,
                shippingFee, totalAmount, shippingAddress, items, paymentDeadlineAt, paidAt, cancelledAt, cancelReason,
                createdAt, updatedAt, null);
    }
}
