package com.nexus.commerce.infrastructure.worker;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.RefundResult;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.Refund;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.commerce.domain.repository.RefundRepository;
import com.nexus.commerce.infrastructure.gateway.PaymentGatewayFactory;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Payment Refund Background Worker (Fix Lỗi 1).
 * Quét định kỳ các bản ghi hoàn tiền (Refund) đang ở trạng thái PENDING
 * (được tạo tự động khi khách thanh toán trễ sau khi đơn hàng đã hết hạn hủy
 * hoặc thanh toán đúp nhiều tab).
 * Tự động gọi API Hoàn tiền qua PaymentGatewayStrategy (VNPAY), cập nhật trạng thái
 * Refund -> COMPLETED và phát sự kiện Outbox order.refunded.v1 để thông báo cho khách hàng.
 */
@Slf4j
@Component
public class PaymentRefundWorker {

    private static final int DEFAULT_BATCH_SIZE = 20;

    private final RefundRepository refundRepository;
    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final PaymentGatewayFactory paymentGatewayFactory;
    private final ObjectMapper objectMapper;
    private final boolean refundEnabled;

    public PaymentRefundWorker(
            RefundRepository refundRepository,
            PaymentRepository paymentRepository,
            OrderRepository orderRepository,
            OutboxEventRepository outboxEventRepository,
            PaymentGatewayFactory paymentGatewayFactory,
            ObjectMapper objectMapper,
            @Value("${nexus.payment.refund-enabled:true}") boolean refundEnabled) {
        this.refundRepository = refundRepository;
        this.paymentRepository = paymentRepository;
        this.orderRepository = orderRepository;
        this.outboxEventRepository = outboxEventRepository;
        this.paymentGatewayFactory = paymentGatewayFactory;
        this.objectMapper = objectMapper;
        this.refundEnabled = refundEnabled;
    }

    @Scheduled(fixedDelayString = "${nexus.payment.refund-ms:30000}")
    @Transactional
    public void processPendingRefunds() {
        if (!refundEnabled) {
            return;
        }

        List<Refund> pendingRefunds = refundRepository.findPendingRefunds(DEFAULT_BATCH_SIZE);
        if (pendingRefunds == null || pendingRefunds.isEmpty()) {
            return;
        }

        log.info("Found [{}] pending refund(s) to execute", pendingRefunds.size());

        for (Refund refund : pendingRefunds) {
            try {
                executeSingleRefund(refund);
            } catch (Exception e) {
                log.error("Failed to process refund [{}] for payment [{}]: {}",
                        refund.getRefundId(), refund.getPaymentId(), e.getMessage(), e);
            }
        }
    }

    @Transactional
    public void executeSingleRefund(Refund refund) {
        Instant now = Instant.now();

        Payment payment = paymentRepository.findById(refund.getPaymentId()).orElse(null);
        if (payment == null) {
            log.error("Payment [{}] not found for refund [{}]. Marking refund as FAILED.",
                    refund.getPaymentId(), refund.getRefundId());
            refund.setStatus("FAILED");
            refund.setReason(appendFailureDetail(refund.getReason(), "Associated payment record not found"));
            refund.setUpdatedAt(now);
            refundRepository.save(refund);
            return;
        }

        try {
            PaymentGatewayStrategy gateway = paymentGatewayFactory.getGateway(payment.getProvider());
            RefundResult result = gateway.refund(refund, payment, "127.0.0.1");

            if (result != null && result.isSuccess()) {
                refund.setStatus("COMPLETED");
                if (result.getProviderRef() != null && !result.getProviderRef().isBlank()) {
                    refund.setProviderRef(result.getProviderRef());
                }
                refund.setCompletedAt(now);
                refund.setUpdatedAt(now);
                refundRepository.save(refund);

                emitOrderRefundedEvent(refund, payment, now);

                log.info("Successfully executed refund [{}] for payment [{}] (order [{}], amount [{}], providerRef [{}])",
                        refund.getRefundId(), refund.getPaymentId(), refund.getOrderId(),
                        refund.getAmount(), refund.getProviderRef());
            } else {
                String failureMsg = (result != null && result.getMessage() != null)
                        ? result.getMessage()
                        : "Gateway rejected refund request";
                refund.setStatus("FAILED");
                refund.setReason(appendFailureDetail(refund.getReason(), failureMsg));
                refund.setUpdatedAt(now);
                refundRepository.save(refund);

                log.warn("Refund [{}] for payment [{}] rejected by gateway: {}",
                        refund.getRefundId(), refund.getPaymentId(), failureMsg);
            }
        } catch (Exception e) {
            refund.setStatus("FAILED");
            refund.setReason(appendFailureDetail(refund.getReason(), e.getMessage()));
            refund.setUpdatedAt(now);
            refundRepository.save(refund);
            log.error("Exception while executing gateway refund [{}] for payment [{}]: {}",
                    refund.getRefundId(), refund.getPaymentId(), e.getMessage(), e);
        }
    }

    private void emitOrderRefundedEvent(Refund refund, Payment payment, Instant now) {
        try {
            Order order = refund.getOrderId() != null
                    ? orderRepository.findById(refund.getOrderId()).orElse(null)
                    : null;

            Map<String, Object> payload = new HashMap<>();
            payload.put("refundId", refund.getRefundId());
            payload.put("paymentId", refund.getPaymentId());
            payload.put("orderId", refund.getOrderId());
            if (order != null) {
                payload.put("orderNumber", order.getOrderNumber());
                payload.put("userId", order.getUserId());
                payload.put("buyerId", order.getUserId());
            }
            payload.put("amount", refund.getAmount());
            payload.put("currency", refund.getCurrency());
            payload.put("provider", payment.getProvider() != null ? payment.getProvider() : "VNPAY");
            payload.put("providerRef", refund.getProviderRef());
            payload.put("reason", refund.getReason());
            payload.put("completedAt", now.toString());

            OutboxEvent outboxEvent = OutboxEvent.builder()
                    .id(UUID.randomUUID())
                    .eventType("order.refunded.v1")
                    .aggregateType("ORDER")
                    .aggregateId(refund.getOrderId())
                    .payload(objectMapper.writeValueAsString(payload))
                    .createdAt(now)
                    .build();

            outboxEventRepository.save(outboxEvent);
        } catch (Exception e) {
            log.error("Failed to create order.refunded.v1 outbox event for refund [{}]: {}",
                    refund.getRefundId(), e.getMessage());
        }
    }

    private String appendFailureDetail(String originalReason, String failureDetail) {
        if (originalReason == null || originalReason.isBlank()) {
            return "Refund failed: " + failureDetail;
        }
        return originalReason + " | Refund failed: " + failureDetail;
    }
}
