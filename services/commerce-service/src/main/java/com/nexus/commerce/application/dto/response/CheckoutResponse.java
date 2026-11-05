package com.nexus.commerce.application.dto.response;

import com.nexus.commerce.domain.model.CheckoutStatus;
import lombok.Builder;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Builder
public record CheckoutResponse(
        UUID checkoutId,
        UUID cartId,
        UUID userId,
        CheckoutStatus status,
        Instant expiresAt,
        String currency,
        BigDecimal subtotal,
        BigDecimal taxAmount,
        BigDecimal discountAmount,
        BigDecimal shippingFee,
        BigDecimal totalAmount,
        List<CheckoutItemResponse> items,
        Instant createdAt,
        Instant updatedAt,
        String shippingAddress,
        String carrierCode,
        String carrierServiceCode,
        Instant estimatedDeliveryAt
) {
    public CheckoutResponse(
            UUID checkoutId,
            UUID cartId,
            UUID userId,
            CheckoutStatus status,
            Instant expiresAt,
            String currency,
            BigDecimal subtotal,
            BigDecimal taxAmount,
            BigDecimal discountAmount,
            BigDecimal shippingFee,
            BigDecimal totalAmount,
            List<CheckoutItemResponse> items,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(
                checkoutId,
                cartId,
                userId,
                status,
                expiresAt,
                currency,
                subtotal,
                taxAmount,
                discountAmount,
                shippingFee,
                totalAmount,
                items,
                createdAt,
                updatedAt,
                null,
                null,
                null,
                null
        );
    }
}
