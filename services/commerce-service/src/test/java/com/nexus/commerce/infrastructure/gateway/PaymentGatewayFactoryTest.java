package com.nexus.commerce.infrastructure.gateway;

import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PaymentGatewayFactoryTest {

    private PaymentGatewayStrategy mockVnPayStrategy;
    private PaymentGatewayFactory factory;

    @BeforeEach
    void setUp() {
        mockVnPayStrategy = mock(PaymentGatewayStrategy.class);
        when(mockVnPayStrategy.getProvider()).thenReturn(PaymentProvider.VNPAY);

        factory = new PaymentGatewayFactory(List.of(mockVnPayStrategy));
    }

    @Test
    @DisplayName("getGateway(PaymentProvider): Should resolve VNPAY strategy successfully")
    void shouldResolveVnPayByEnum() {
        PaymentGatewayStrategy strategy = factory.getGateway(PaymentProvider.VNPAY);
        assertThat(strategy).isSameAs(mockVnPayStrategy);
    }

    @Test
    @DisplayName("getGateway(String): Should resolve VNPAY strategy by string case-insensitively")
    void shouldResolveVnPayByString() {
        PaymentGatewayStrategy strategy = factory.getGateway("vnpay");
        assertThat(strategy).isSameAs(mockVnPayStrategy);
    }

    @Test
    @DisplayName("getGateway: Should throw BusinessException when provider is not supported")
    void shouldThrowWhenProviderUnsupported() {
        assertThatThrownBy(() -> factory.getGateway(PaymentProvider.PAYOS))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COMMERCE_PAYMENT_PROVIDER_NOT_SUPPORTED);
    }
}
