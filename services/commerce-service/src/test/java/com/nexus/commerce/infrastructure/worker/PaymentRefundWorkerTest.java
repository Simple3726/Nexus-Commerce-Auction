package com.nexus.commerce.infrastructure.worker;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.RefundResult;
import com.nexus.commerce.application.dto.TransactionStatusResult;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.domain.model.Refund;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.commerce.domain.repository.RefundRepository;
import com.nexus.commerce.infrastructure.gateway.PaymentGatewayFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PaymentRefundWorkerTest {

    @Mock
    private RefundRepository refundRepository;
    @Mock
    private PaymentRepository paymentRepository;
    @Mock
    private OrderRepository orderRepository;
    @Mock
    private OutboxEventRepository outboxEventRepository;

    private PaymentRefundWorker worker;
    private boolean gatewayShouldSucceed = true;

    private UUID refundId;
    private UUID paymentId;
    private UUID orderId;
    private UUID userId;

    @BeforeEach
    void setUp() {
        refundId = UUID.randomUUID();
        paymentId = UUID.randomUUID();
        orderId = UUID.randomUUID();
        userId = UUID.randomUUID();
        gatewayShouldSucceed = true;

        PaymentGatewayStrategy stubVnPayGateway = new PaymentGatewayStrategy() {
            @Override
            public PaymentProvider getProvider() {
                return PaymentProvider.VNPAY;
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
                return RefundResult.builder()
                        .isSuccess(gatewayShouldSucceed)
                        .providerRef(gatewayShouldSucceed ? "VNP_RF_" + refund.getRefundId() : null)
                        .refundAmount(refund.getAmount())
                        .message(gatewayShouldSucceed ? "VNPAY refund processed successfully" : "VNPAY gateway error 99")
                        .build();
            }
        };

        PaymentGatewayFactory gatewayFactory = new PaymentGatewayFactory(List.of(stubVnPayGateway));

        worker = new PaymentRefundWorker(
                refundRepository,
                paymentRepository,
                orderRepository,
                outboxEventRepository,
                gatewayFactory,
                new ObjectMapper(),
                true
        );
    }

    @Test
    @DisplayName("processPendingRefunds: Should execute VNPAY refund, mark COMPLETED, and emit order.refunded.v1 outbox event")
    void shouldExecutePendingRefundAndEmitOutboxEvent() {
        Refund pendingRefund = Refund.builder()
                .refundId(refundId)
                .paymentId(paymentId)
                .orderId(orderId)
                .amount(new BigDecimal("500000.00"))
                .currency("VND")
                .reason("Auto-refund: Customer paid after order expiration/cancellation")
                .status("PENDING")
                .createdAt(Instant.now().minusSeconds(60))
                .build();

        Payment payment = Payment.builder()
                .paymentId(paymentId)
                .orderId(orderId)
                .provider("VNPAY")
                .status(PaymentStatus.SUCCEEDED)
                .amount(new BigDecimal("500000.00"))
                .currency("VND")
                .providerRef("ORD-2026-888_1")
                .build();

        Order order = Order.builder()
                .orderId(orderId)
                .orderNumber("ORD-2026-888")
                .userId(userId)
                .status(OrderStatus.CANCELLED)
                .build();

        when(refundRepository.findPendingRefunds(anyInt())).thenReturn(List.of(pendingRefund));
        when(paymentRepository.findById(paymentId)).thenReturn(Optional.of(payment));
        when(orderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(refundRepository.save(any(Refund.class))).thenAnswer(inv -> inv.getArgument(0));

        worker.processPendingRefunds();

        ArgumentCaptor<Refund> refundCaptor = ArgumentCaptor.forClass(Refund.class);
        verify(refundRepository).save(refundCaptor.capture());
        Refund savedRefund = refundCaptor.getValue();
        assertThat(savedRefund.getStatus()).isEqualTo("COMPLETED");
        assertThat(savedRefund.getProviderRef()).isEqualTo("VNP_RF_" + refundId);
        assertThat(savedRefund.getCompletedAt()).isNotNull();

        ArgumentCaptor<OutboxEvent> outboxCaptor = ArgumentCaptor.forClass(OutboxEvent.class);
        verify(outboxEventRepository).save(outboxCaptor.capture());
        OutboxEvent emitted = outboxCaptor.getValue();
        assertThat(emitted.getEventType()).isEqualTo("order.refunded.v1");
        assertThat(emitted.getAggregateId()).isEqualTo(orderId);
        assertThat(emitted.getPayload()).contains("ORD-2026-888");
        assertThat(emitted.getPayload()).contains("VNP_RF_" + refundId);
    }

    @Test
    @DisplayName("processPendingRefunds: Should mark refund as FAILED when gateway returns failure")
    void shouldMarkRefundFailedWhenGatewayFails() {
        gatewayShouldSucceed = false;

        Refund pendingRefund = Refund.builder()
                .refundId(refundId)
                .paymentId(paymentId)
                .orderId(orderId)
                .amount(new BigDecimal("500000.00"))
                .currency("VND")
                .reason("Auto-refund: Duplicate payment")
                .status("PENDING")
                .build();

        Payment payment = Payment.builder()
                .paymentId(paymentId)
                .orderId(orderId)
                .provider("VNPAY")
                .status(PaymentStatus.SUCCEEDED)
                .amount(new BigDecimal("500000.00"))
                .build();

        when(refundRepository.findPendingRefunds(anyInt())).thenReturn(List.of(pendingRefund));
        when(paymentRepository.findById(paymentId)).thenReturn(Optional.of(payment));
        when(refundRepository.save(any(Refund.class))).thenAnswer(inv -> inv.getArgument(0));

        worker.processPendingRefunds();

        ArgumentCaptor<Refund> refundCaptor = ArgumentCaptor.forClass(Refund.class);
        verify(refundRepository).save(refundCaptor.capture());
        Refund savedRefund = refundCaptor.getValue();
        assertThat(savedRefund.getStatus()).isEqualTo("FAILED");
        assertThat(savedRefund.getReason()).contains("VNPAY gateway error 99");
        verify(outboxEventRepository, never()).save(any());
    }

    @Test
    @DisplayName("processPendingRefunds: Should skip execution when worker is disabled")
    void shouldSkipWhenDisabled() {
        PaymentRefundWorker disabledWorker = new PaymentRefundWorker(
                refundRepository,
                paymentRepository,
                orderRepository,
                outboxEventRepository,
                new PaymentGatewayFactory(List.of()),
                new ObjectMapper(),
                false
        );

        disabledWorker.processPendingRefunds();

        verify(refundRepository, never()).findPendingRefunds(anyInt());
    }
}
