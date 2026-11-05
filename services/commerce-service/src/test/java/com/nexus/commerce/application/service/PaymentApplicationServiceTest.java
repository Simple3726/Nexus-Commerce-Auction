package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.*;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.domain.repository.PaymentCallbackRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.commerce.infrastructure.gateway.PaymentGatewayFactory;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentApplicationServiceTest {

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private PaymentCallbackRepository paymentCallbackRepository;

    @Mock
    private PaymentGatewayFactory paymentGatewayFactory;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private OrderStatusHistoryRepository orderStatusHistoryRepository;

    @Mock
    private FulfillmentClientPort fulfillmentClientPort;

    @Mock
    private ObjectMapper objectMapper;

    @Mock
    private PaymentGatewayStrategy vnpayStrategy;

    @InjectMocks
    private PaymentApplicationService service;

    private UUID orderId;
    private Order sampleOrder;

    @BeforeEach
    void setUp() {
        orderId = UUID.randomUUID();
        sampleOrder = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-20261104-001")
                .userId(UUID.randomUUID())
                .status(OrderStatus.PENDING_PAYMENT)
                .currency("VND")
                .totalAmount(BigDecimal.valueOf(500000))
                .build();
    }

    @Test
    @DisplayName("initiatePayment creates payment attempt and returns session result")
    void initiatePayment_success() {
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);
        when(paymentRepository.findLatestByOrderId(orderId)).thenReturn(Optional.empty());

        PaymentSessionResult expectedSession = PaymentSessionResult.builder()
                .paymentUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?order=123")
                .provider(PaymentProvider.VNPAY)
                .providerRef("ORD-20261104-001_1")
                .expiresAt(Instant.now().plusSeconds(900))
                .build();

        when(vnpayStrategy.createPaymentSession(any(Payment.class), eq("ORD-20261104-001"), any()))
                .thenReturn(expectedSession);

        PaymentSessionResult result = service.initiatePayment(sampleOrder, "127.0.0.1", "VNPAY");

        assertThat(result).isNotNull();
        assertThat(result.getPaymentUrl()).contains("vnpayment.vn");
        assertThat(result.getProviderRef()).isEqualTo("ORD-20261104-001_1");
        verify(paymentRepository).save(any(Payment.class));
    }

    @Test
    @DisplayName("initiatePayment throws COMMERCE_ORDER_ALREADY_PAID when order is already PAID")
    void initiatePayment_alreadyPaid_throwsException() {
        sampleOrder.setStatus(OrderStatus.PAID);

        assertThatThrownBy(() -> service.initiatePayment(sampleOrder, "127.0.0.1", "VNPAY"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COMMERCE_ORDER_ALREADY_PAID);

        verify(paymentRepository, never()).save(any());
    }

    @Test
    @DisplayName("processVnPayIpn with valid checksum updates payment to SUCCEEDED and order to PAID")
    void processVnPayIpn_validSuccess_updatesToPaid() {
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);

        Map<String, String> params = Map.of(
                "vnp_TxnRef", "ORD-20261104-001_1",
                "vnp_TransactionNo", "14567890",
                "vnp_Amount", "50000000",
                "vnp_ResponseCode", "00"
        );

        when(vnpayStrategy.verifyWebhook(params)).thenReturn(WebhookVerificationResult.builder()
                .isValid(true)
                .isSuccess(true)
                .responseCode("00")
                .providerRef("ORD-20261104-001_1")
                .transactionNo("14567890")
                .message("Success")
                .rawPayload(params)
                .build());

        Payment payment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(orderId)
                .amount(BigDecimal.valueOf(500000))
                .status(PaymentStatus.PENDING)
                .build();

        when(paymentCallbackRepository.existsByProviderAndProviderEventId("VNPAY", "14567890")).thenReturn(false);
        when(paymentRepository.findByProviderAndProviderRef("VNPAY", "ORD-20261104-001_1")).thenReturn(Optional.of(payment));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(sampleOrder));

        Map<String, String> response = service.processVnPayIpn(params);

        assertThat(response).containsEntry("RspCode", "00");
        assertThat(response).containsEntry("Message", "Confirm Success");

        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(sampleOrder.getStatus()).isEqualTo(OrderStatus.PAID);
        verify(paymentRepository).save(payment);
        verify(orderRepository).save(sampleOrder);
        verify(orderStatusHistoryRepository).save(any());
        verify(fulfillmentClientPort).commitReservation(isNull(), eq(orderId), eq("ORD-20261104-001_1"));
    }

    @Test
    @DisplayName("processVnPayIpn duplicate callback returns 00 Confirm Success idempotently")
    void processVnPayIpn_duplicate_returnsSuccessIdempotently() {
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);

        Map<String, String> params = Map.of(
                "vnp_TxnRef", "ORD-20261104-001_1",
                "vnp_TransactionNo", "14567890"
        );

        when(vnpayStrategy.verifyWebhook(params)).thenReturn(WebhookVerificationResult.builder()
                .isValid(true)
                .isSuccess(true)
                .responseCode("00")
                .providerRef("ORD-20261104-001_1")
                .transactionNo("14567890")
                .message("Success")
                .rawPayload(params)
                .build());

        when(paymentCallbackRepository.existsByProviderAndProviderEventId("VNPAY", "14567890")).thenReturn(true);

        Map<String, String> response = service.processVnPayIpn(params);

        assertThat(response).containsEntry("RspCode", "00");
        verify(paymentRepository, never()).save(any());
    }

    @Test
    @DisplayName("processVnPayIpn invalid signature returns 97 Invalid Checksum")
    void processVnPayIpn_invalidChecksum_returns97() {
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);

        Map<String, String> params = Map.of("vnp_TxnRef", "FAKE");

        when(vnpayStrategy.verifyWebhook(params)).thenReturn(WebhookVerificationResult.builder()
                .isValid(false)
                .isSuccess(false)
                .responseCode("97")
                .message("Invalid Checksum")
                .rawPayload(params)
                .build());

        Map<String, String> response = service.processVnPayIpn(params);

        assertThat(response).containsEntry("RspCode", "97");
        verify(paymentRepository, never()).save(any());
    }

    @Test
    @DisplayName("processVnPayIpn order not found returns 01 Order Not Found")
    void processVnPayIpn_orderNotFound_returns01() {
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);

        Map<String, String> params = Map.of(
                "vnp_TxnRef", "UNKNOWN_REF",
                "vnp_TransactionNo", "99999"
        );

        when(vnpayStrategy.verifyWebhook(params)).thenReturn(WebhookVerificationResult.builder()
                .isValid(true)
                .isSuccess(true)
                .responseCode("00")
                .providerRef("UNKNOWN_REF")
                .transactionNo("99999")
                .message("Success")
                .rawPayload(params)
                .build());

        when(paymentCallbackRepository.existsByProviderAndProviderEventId("VNPAY", "99999")).thenReturn(false);
        when(paymentRepository.findByProviderAndProviderRef("VNPAY", "UNKNOWN_REF")).thenReturn(Optional.empty());

        Map<String, String> response = service.processVnPayIpn(params);

        assertThat(response).containsEntry("RspCode", "01");
    }

    @Test
    @DisplayName("processVnPayIpn amount mismatch returns 04 Invalid Amount")
    void processVnPayIpn_amountMismatch_returns04() {
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);

        Map<String, String> params = Map.of(
                "vnp_TxnRef", "ORD-20261104-001_1",
                "vnp_TransactionNo", "14567890",
                "vnp_Amount", "100000" // Wrong amount
        );

        when(vnpayStrategy.verifyWebhook(params)).thenReturn(WebhookVerificationResult.builder()
                .isValid(true)
                .isSuccess(true)
                .responseCode("00")
                .providerRef("ORD-20261104-001_1")
                .transactionNo("14567890")
                .message("Success")
                .rawPayload(params)
                .build());

        Payment payment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(orderId)
                .amount(BigDecimal.valueOf(500000)) // Expected 500000 * 100 = 50000000
                .status(PaymentStatus.PENDING)
                .build();

        when(paymentCallbackRepository.existsByProviderAndProviderEventId("VNPAY", "14567890")).thenReturn(false);
        when(paymentRepository.findByProviderAndProviderRef("VNPAY", "ORD-20261104-001_1")).thenReturn(Optional.of(payment));

        Map<String, String> response = service.processVnPayIpn(params);

        assertThat(response).containsEntry("RspCode", "04");
    }

    @Test
    @DisplayName("initiatePayment reuses active pending session without creating new attempt")
    void initiatePayment_existingActiveAttempt_reusesSessionWithoutCreatingNewAttempt() {
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);

        Payment activePayment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(orderId)
                .attemptNo(1)
                .status(PaymentStatus.PENDING)
                .expiresAt(Instant.now().plusSeconds(600))
                .build();

        when(paymentRepository.findLatestByOrderId(orderId)).thenReturn(Optional.of(activePayment));

        PaymentSessionResult activeSession = PaymentSessionResult.builder()
                .paymentUrl("https://sandbox.vnpayment.vn/active-url")
                .provider(PaymentProvider.VNPAY)
                .providerRef("ORD-20261104-001_1")
                .expiresAt(activePayment.getExpiresAt())
                .build();

        when(vnpayStrategy.createPaymentSession(eq(activePayment), eq("ORD-20261104-001"), any()))
                .thenReturn(activeSession);

        PaymentSessionResult result = service.initiatePayment(sampleOrder, "127.0.0.1", "VNPAY");

        assertThat(result).isNotNull();
        assertThat(result.getPaymentUrl()).isEqualTo("https://sandbox.vnpayment.vn/active-url");
        verify(paymentRepository, never()).save(any(Payment.class));
    }

    @Test
    @DisplayName("initiatePayment throws COMMERCE_PAYMENT_MAX_ATTEMPTS_EXCEEDED when max attempts reached")
    void initiatePayment_maxAttemptsExceeded_throwsException() {
        Payment failedAttempt3 = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(orderId)
                .attemptNo(3)
                .status(PaymentStatus.FAILED)
                .expiresAt(Instant.now().minusSeconds(100))
                .build();

        when(paymentRepository.findLatestByOrderId(orderId)).thenReturn(Optional.of(failedAttempt3));

        assertThatThrownBy(() -> service.initiatePayment(sampleOrder, "127.0.0.1", "VNPAY"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COMMERCE_PAYMENT_MAX_ATTEMPTS_EXCEEDED);
    }

    @Test
    @DisplayName("processVnPayIpn still confirms payment when fulfillment commitReservation fails")
    void processVnPayIpn_fulfillmentCommitFails_stillSucceedsAndConfirmsPayment() {
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);

        Map<String, String> params = Map.of(
                "vnp_TxnRef", "ORD-20261104-001_1",
                "vnp_TransactionNo", "14567890",
                "vnp_Amount", "50000000",
                "vnp_ResponseCode", "00"
        );

        when(vnpayStrategy.verifyWebhook(params)).thenReturn(WebhookVerificationResult.builder()
                .isValid(true)
                .isSuccess(true)
                .responseCode("00")
                .providerRef("ORD-20261104-001_1")
                .transactionNo("14567890")
                .message("Success")
                .rawPayload(params)
                .build());

        Payment payment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(orderId)
                .amount(BigDecimal.valueOf(500000))
                .status(PaymentStatus.PENDING)
                .build();

        when(paymentCallbackRepository.existsByProviderAndProviderEventId("VNPAY", "14567890")).thenReturn(false);
        when(paymentRepository.findByProviderAndProviderRef("VNPAY", "ORD-20261104-001_1")).thenReturn(Optional.of(payment));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(sampleOrder));

        // Fulfillment commitReservation throws exception
        doThrow(new RuntimeException("Fulfillment connection reset"))
                .when(fulfillmentClientPort).commitReservation(isNull(), eq(orderId), eq("ORD-20261104-001_1"));

        Map<String, String> response = service.processVnPayIpn(params);

        assertThat(response).containsEntry("RspCode", "00");
        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(sampleOrder.getStatus()).isEqualTo(OrderStatus.PAID);
        verify(paymentRepository).save(payment);
        verify(orderRepository).save(sampleOrder);
    }

    @Test
    @DisplayName("processVnPayIpn concurrent duplicate callback caught by DataIntegrityViolationException returns 00")
    void processVnPayIpn_concurrentDuplicate_returns00ConfirmSuccess() {
        when(paymentGatewayFactory.getGateway(PaymentProvider.VNPAY)).thenReturn(vnpayStrategy);

        Map<String, String> params = Map.of(
                "vnp_TxnRef", "ORD-20261104-001_1",
                "vnp_TransactionNo", "14567890",
                "vnp_Amount", "50000000",
                "vnp_ResponseCode", "00"
        );

        when(vnpayStrategy.verifyWebhook(params)).thenReturn(WebhookVerificationResult.builder()
                .isValid(true)
                .isSuccess(true)
                .responseCode("00")
                .providerRef("ORD-20261104-001_1")
                .transactionNo("14567890")
                .message("Success")
                .rawPayload(params)
                .build());

        Payment payment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(orderId)
                .amount(BigDecimal.valueOf(500000))
                .status(PaymentStatus.PENDING)
                .build();

        when(paymentCallbackRepository.existsByProviderAndProviderEventId("VNPAY", "14567890")).thenReturn(false);
        when(paymentRepository.findByProviderAndProviderRef("VNPAY", "ORD-20261104-001_1")).thenReturn(Optional.of(payment));
        when(paymentCallbackRepository.save(any(PaymentCallback.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique constraint"));

        Map<String, String> response = service.processVnPayIpn(params);

        assertThat(response).containsEntry("RspCode", "00");
        assertThat(response).containsEntry("Message", "Confirm Success");
    }
}

