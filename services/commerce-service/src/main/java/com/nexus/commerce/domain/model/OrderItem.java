package com.nexus.commerce.domain.model;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderItem {

    private UUID orderItemId;
    private UUID orderId;
    private UUID productId;
    private UUID skuId;
    private UUID sellerId;
    private UUID categoryId;
    private String categoryName;
    private String productName;
    private String skuCode;
    private String variantName;
    private String productImageUrl;
    private int quantity;
    private BigDecimal unitPrice;

    @Builder.Default
    private BigDecimal discountAmount = BigDecimal.ZERO;

    private BigDecimal subtotal;
    private Instant createdAt;
    private Instant updatedAt;

    public static OrderItem create(UUID orderId, UUID productId, UUID skuId, UUID sellerId,
                                   String productName, String skuCode, String variantName,
                                   String productImageUrl, int quantity, BigDecimal unitPrice,
                                   BigDecimal discountAmount) {
        if (quantity <= 0) {
            throw new BusinessException(CommerceErrorCode.INVALID_QUANTITY);
        }
        if (unitPrice == null || unitPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Unit price must not be null or negative");
        }
        BigDecimal discount = discountAmount != null ? discountAmount : BigDecimal.ZERO;
        BigDecimal gross = unitPrice.multiply(BigDecimal.valueOf(quantity));
        BigDecimal subtotal = gross.subtract(discount);
        if (subtotal.compareTo(BigDecimal.ZERO) < 0) {
            subtotal = BigDecimal.ZERO;
        }

        Instant now = Instant.now();
        return OrderItem.builder()
                .orderItemId(UUID.randomUUID())
                .orderId(orderId)
                .productId(productId)
                .skuId(skuId)
                .sellerId(sellerId)
                .productName(truncate(productName, 255))
                .skuCode(truncate(skuCode, 100))
                .variantName(truncate(variantName, 255))
                .productImageUrl(stripUrlFragment(productImageUrl))
                .quantity(quantity)
                .unitPrice(unitPrice)
                .discountAmount(discount)
                .subtotal(subtotal)
                .createdAt(now)
                .updatedAt(now)
                .build();
    }

    public void setCategoryName(String categoryName) {
        this.categoryName = truncate(categoryName, 255);
    }

    private static String stripUrlFragment(String rawUrl) {
        if (rawUrl == null) {
            return null;
        }
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        int hashIndex = trimmed.indexOf('#');
        String clean = hashIndex >= 0 ? trimmed.substring(0, hashIndex).trim() : trimmed;
        return clean.isEmpty() ? null : clean;
    }

    private static String truncate(String value, int maxLength) {
        if (value == null) {
            return null;
        }
        return value.length() > maxLength ? value.substring(0, maxLength) : value;
    }
}
