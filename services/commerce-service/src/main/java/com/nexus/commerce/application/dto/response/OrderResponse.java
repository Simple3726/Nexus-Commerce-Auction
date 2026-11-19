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
        String statusLabel,
        String currency,
        BigDecimal subtotal,
        BigDecimal taxAmount,
        BigDecimal discountAmount,
        BigDecimal shippingFee,
        BigDecimal totalAmount,
        String shippingAddress,
        OrderReceiverDto receiver,
        String carrierCode,
        String carrierServiceCode,
        String trackingNumber,
        boolean statusLockedByAdmin,
        List<OrderItemResponse> items,
        List<OrderStatusHistoryResponse> statusHistory,
        Instant paymentDeadlineAt,
        Instant paidAt,
        Instant cancelledAt,
        String cancelReason,
        Instant completedAt,
        Instant createdAt,
        Instant updatedAt,
        String paymentUrl,
        String paymentMethod,
        UUID auctionId
) {
    public OrderResponse(
            UUID orderId,
            String orderNumber,
            UUID checkoutId,
            UUID userId,
            String source,
            OrderStatus status,
            String statusLabel,
            String currency,
            BigDecimal subtotal,
            BigDecimal taxAmount,
            BigDecimal discountAmount,
            BigDecimal shippingFee,
            BigDecimal totalAmount,
            String shippingAddress,
            OrderReceiverDto receiver,
            String carrierCode,
            String carrierServiceCode,
            String trackingNumber,
            boolean statusLockedByAdmin,
            List<OrderItemResponse> items,
            List<OrderStatusHistoryResponse> statusHistory,
            Instant paymentDeadlineAt,
            Instant paidAt,
            Instant cancelledAt,
            String cancelReason,
            Instant completedAt,
            Instant createdAt,
            Instant updatedAt,
            String paymentUrl,
            String paymentMethod
    ) {
        this(orderId, orderNumber, checkoutId, userId, source, status, statusLabel,
                currency, subtotal, taxAmount, discountAmount, shippingFee, totalAmount,
                shippingAddress, receiver, carrierCode, carrierServiceCode, trackingNumber, statusLockedByAdmin,
                items, statusHistory, paymentDeadlineAt, paidAt, cancelledAt, cancelReason, completedAt,
                createdAt, updatedAt, paymentUrl, paymentMethod, null);
    }

    public OrderResponse(
            UUID orderId,
            String orderNumber,
            UUID checkoutId,
            UUID userId,
            String source,
            OrderStatus status,
            String statusLabel,
            String currency,
            BigDecimal subtotal,
            BigDecimal taxAmount,
            BigDecimal discountAmount,
            BigDecimal shippingFee,
            BigDecimal totalAmount,
            String shippingAddress,
            OrderReceiverDto receiver,
            String carrierCode,
            String carrierServiceCode,
            String trackingNumber,
            boolean statusLockedByAdmin,
            List<OrderItemResponse> items,
            List<OrderStatusHistoryResponse> statusHistory,
            Instant paymentDeadlineAt,
            Instant paidAt,
            Instant cancelledAt,
            String cancelReason,
            Instant completedAt,
            Instant createdAt,
            Instant updatedAt,
            String paymentUrl
    ) {
        this(orderId, orderNumber, checkoutId, userId, source, status, statusLabel,
                currency, subtotal, taxAmount, discountAmount, shippingFee, totalAmount,
                shippingAddress, receiver, carrierCode, carrierServiceCode, trackingNumber, statusLockedByAdmin,
                items, statusHistory, paymentDeadlineAt, paidAt, cancelledAt, cancelReason, completedAt,
                createdAt, updatedAt, paymentUrl, null);
    }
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
            Instant updatedAt,
            String paymentUrl
    ) {
        this(orderId, orderNumber, checkoutId, userId, source, status,
                status != null ? status.getLabelVi() : null,
                currency, subtotal, taxAmount, discountAmount, shippingFee, totalAmount,
                shippingAddress, null, null, null, null, false,
                items, List.of(), paymentDeadlineAt, paidAt, cancelledAt, cancelReason, null,
                createdAt, updatedAt, paymentUrl);
    }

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
        this(orderId, orderNumber, checkoutId, userId, source, status,
                status != null ? status.getLabelVi() : null,
                currency, subtotal, taxAmount, discountAmount, shippingFee, totalAmount,
                shippingAddress, null, null, null, null, false,
                items, List.of(), paymentDeadlineAt, paidAt, cancelledAt, cancelReason, null,
                createdAt, updatedAt, null);
    }
}
