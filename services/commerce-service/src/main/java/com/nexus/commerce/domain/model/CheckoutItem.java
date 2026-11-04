package com.nexus.commerce.domain.model;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CheckoutItem {

    private UUID checkoutItemId;
    private UUID checkoutId;
    private UUID productId;
    private UUID skuId;
    private UUID sellerId;
    private String productName;
    private String skuCode;
    private String variantName;
    private int quantity;
    private BigDecimal unitPrice;
    private BigDecimal subtotal;

    public static CheckoutItem create(UUID checkoutId, UUID productId, UUID skuId, UUID sellerId,
                                      String productName, String skuCode, String variantName,
                                      int quantity, BigDecimal unitPrice) {
        if (quantity <= 0) {
            throw new BusinessException(CommerceErrorCode.INVALID_QUANTITY);
        }
        if (unitPrice == null || unitPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Unit price must not be null or negative");
        }
        BigDecimal calculatedSubtotal = unitPrice.multiply(BigDecimal.valueOf(quantity));
        return CheckoutItem.builder()
                .checkoutItemId(UUID.randomUUID())
                .checkoutId(checkoutId)
                .productId(productId)
                .skuId(skuId)
                .sellerId(sellerId)
                .productName(productName)
                .skuCode(skuCode)
                .variantName(variantName)
                .quantity(quantity)
                .unitPrice(unitPrice)
                .subtotal(calculatedSubtotal)
                .build();
    }
}

