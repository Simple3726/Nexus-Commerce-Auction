package com.nexus.commerce.infrastructure.gateway;

import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.common.exception.BusinessException;
import org.springframework.stereotype.Component;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Factory quản lý và phân giải các cổng thanh toán (Strategy Pattern) qua Dependency Injection.
 * Tương tự kiến trúc OAuth2VerifierFactory ở user-service.
 */
@Component
public class PaymentGatewayFactory {

    private final Map<PaymentProvider, PaymentGatewayStrategy> gatewayStrategies = new EnumMap<>(PaymentProvider.class);

    public PaymentGatewayFactory(List<PaymentGatewayStrategy> strategies) {
        if (strategies != null) {
            for (PaymentGatewayStrategy strategy : strategies) {
                gatewayStrategies.put(strategy.getProvider(), strategy);
            }
        }
    }

    /**
     * Lấy chiến lược xử lý thanh toán theo enum PaymentProvider.
     */
    public PaymentGatewayStrategy getGateway(PaymentProvider provider) {
        if (provider == null) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_PAYMENT_PROVIDER_NOT_SUPPORTED);
        }
        PaymentGatewayStrategy strategy = gatewayStrategies.get(provider);
        if (strategy == null) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_PAYMENT_PROVIDER_NOT_SUPPORTED);
        }
        return strategy;
    }

    /**
     * Lấy chiến lược xử lý thanh toán theo chuỗi tên provider (ví dụ: "VNPAY", "PAYOS").
     */
    public PaymentGatewayStrategy getGateway(String providerName) {
        if (providerName == null || providerName.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_PAYMENT_PROVIDER_NOT_SUPPORTED);
        }
        try {
            PaymentProvider provider = PaymentProvider.valueOf(providerName.trim().toUpperCase());
            return getGateway(provider);
        } catch (IllegalArgumentException e) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_PAYMENT_PROVIDER_NOT_SUPPORTED);
        }
    }
}
