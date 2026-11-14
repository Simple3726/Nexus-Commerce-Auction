package com.nexus.commerce.infrastructure.gateway;

import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.RefundResult;
import com.nexus.commerce.application.dto.TransactionStatusResult;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.Refund;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PaymentGatewayFactoryTest {

    private PaymentGatewayStrategy stubVnPayStrategy;
    private PaymentGatewayFactory factory;

    @BeforeEach
    void setUp() {
        stubVnPayStrategy = new StubPaymentGatewayStrategy(PaymentProvider.VNPAY);
        factory = new PaymentGatewayFactory(List.of(stubVnPayStrategy));
    }

    @Test
    @DisplayName("getGateway(PaymentProvider): Should resolve VNPAY strategy successfully")
    void shouldResolveVnPayByEnum() {
        PaymentGatewayStrategy strategy = factory.getGateway(PaymentProvider.VNPAY);
        assertThat(strategy).isSameAs(stubVnPayStrategy);
    }

    @Test
    @DisplayName("getGateway(String): Should resolve VNPAY strategy by string case-insensitively")
    void shouldResolveVnPayByString() {
        PaymentGatewayStrategy strategy = factory.getGateway("vnpay");
        assertThat(strategy).isSameAs(stubVnPayStrategy);
    }

    @Test
    @DisplayName("getGateway: Should throw BusinessException when provider is not supported")
    void shouldThrowWhenProviderUnsupported() {
        assertThatThrownBy(() -> factory.getGateway(PaymentProvider.PAYOS))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COMMERCE_PAYMENT_PROVIDER_NOT_SUPPORTED);
    }

    private static class StubPaymentGatewayStrategy implements PaymentGatewayStrategy {
        private final PaymentProvider provider;

        StubPaymentGatewayStrategy(PaymentProvider provider) {
            this.provider = provider;
        }

        @Override
        public PaymentProvider getProvider() {
            return provider;
        }

        @Override
        public PaymentSessionResult createPaymentSession(Payment payment, String orderNumber, String clientIp) {
            return null;
        }

        @Override
        public WebhookVerificationResult verifyWebhook(Map<String, String> queryParams) {
            return null;
        }

        @Override
        public TransactionStatusResult queryTransactionStatus(Payment payment, String orderNumber) {
            return null;
        }

        @Override
        public RefundResult refund(Refund refund, Payment payment, String clientIp) {
            return null;
        }
    }
}
