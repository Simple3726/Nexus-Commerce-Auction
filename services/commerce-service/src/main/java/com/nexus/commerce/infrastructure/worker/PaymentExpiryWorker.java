package com.nexus.commerce.infrastructure.worker;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Payment Expiry Background Worker.
 * Quét định kỳ các phiên thanh toán PENDING đã quá hạn (expires_at < now).
 * Đánh dấu Payment là EXPIRED. Nếu đơn hàng đã đạt tối đa số lần thử (attempt >= 3)
 * hoặc đã quá thời hạn thanh toán tổng thể (15m + grace period), worker sẽ hủy đơn (CANCELLED)
 * và phát sự kiện outbox order.cancelled.v1.
 */
@Slf4j
@Component
public class PaymentExpiryWorker {

    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final ObjectMapper objectMapper;
    private final boolean expiryEnabled;
    private final int gracePeriodMinutes;
    private final int maxAttempts;

    public PaymentExpiryWorker(
            PaymentRepository paymentRepository,
            OrderRepository orderRepository,
            OrderStatusHistoryRepository orderStatusHistoryRepository,
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            @Value("${nexus.payment.expiry-enabled:true}") boolean expiryEnabled,
            @Value("${nexus.payment.grace-period-minutes:2}") int gracePeriodMinutes,
            @Value("${nexus.payment.max-attempts:3}") int maxAttempts) {
        this.paymentRepository = paymentRepository;
        this.orderRepository = orderRepository;
        this.orderStatusHistoryRepository = orderStatusHistoryRepository;
        this.outboxEventRepository = outboxEventRepository;
        this.objectMapper = objectMapper;
        this.expiryEnabled = expiryEnabled;
        this.gracePeriodMinutes = gracePeriodMinutes;
        this.maxAttempts = maxAttempts;
    }

    @Scheduled(fixedDelayString = "${nexus.payment.expiry-ms:60000}")
    public void expirePendingPayments() {
        if (!expiryEnabled) {
            return;
        }

        Instant now = Instant.now();
        List<Payment> expiredPayments = paymentRepository.findPendingExpired(now);
        if (expiredPayments == null || expiredPayments.isEmpty()) {
            return;
        }

        log.info("Found [{}] expired pending payment(s) to process", expiredPayments.size());

        for (Payment payment : expiredPayments) {
            try {
                processExpiredPayment(payment, now);
            } catch (Exception e) {
                log.error("Failed to process expiration for payment [{}]: {}",
                        payment.getPaymentId(), e.getMessage(), e);
            }
        }
    }

    @Transactional
    public void processExpiredPayment(Payment payment, Instant now) {
        // 1. Cập nhật Payment -> EXPIRED
        payment.setStatus(PaymentStatus.EXPIRED);
        payment.setFailureCode("EXPIRED");
        payment.setFailureReason("Payment session expired after timeout threshold");
        payment.setUpdatedAt(now);
        paymentRepository.save(payment);

        log.info("Payment [{}] for order [{}] (attempt {}) marked as EXPIRED",
                payment.getPaymentId(), payment.getOrderId(), payment.getAttemptNo());

        // 2. Kiểm tra Order liên kết
        if (payment.getOrderId() == null) {
            return;
        }

        Order order = orderRepository.findById(payment.getOrderId()).orElse(null);
        if (order == null || order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            return;
        }

        // 3. Quyết định hủy đơn hàng nếu hết số lần thử hoặc hết thời gian tối đa
        boolean reachedMaxAttempts = payment.getAttemptNo() >= maxAttempts;
        Instant orderExpiryDeadline = order.getCreatedAt() != null
                ? order.getCreatedAt().plus(15 + gracePeriodMinutes, ChronoUnit.MINUTES)
                : now;
        boolean pastOrderDeadline = now.isAfter(orderExpiryDeadline);

        if (reachedMaxAttempts || pastOrderDeadline) {
            order.setStatus(OrderStatus.CANCELLED);
            order.setUpdatedAt(now);
            orderRepository.save(order);

            String cancellationReason = reachedMaxAttempts
                    ? "Order auto-cancelled: Exceeded max payment attempts (" + maxAttempts + ")"
                    : "Order auto-cancelled: Payment timeout window expired";

            OrderStatusHistory history = OrderStatusHistory.builder()
                    .historyId(UUID.randomUUID())
                    .orderId(order.getOrderId())
                    .oldStatus(OrderStatus.PENDING_PAYMENT.name())
                    .newStatus(OrderStatus.CANCELLED.name())
                    .changedAt(now)
                    .note(cancellationReason)
                    .build();
            orderStatusHistoryRepository.save(history);

            // Bắn Outbox Event order.cancelled.v1
            emitOrderCancelledEvent(order, reachedMaxAttempts ? "MAX_ATTEMPTS_EXCEEDED" : "PAYMENT_TIMEOUT", now);

            log.info("Order [{}] CANCELLED due to payment expiration (reason: {})",
                    order.getOrderId(), cancellationReason);
        } else {
            log.info("Order [{}] remains in PENDING_PAYMENT (attempt {} of {}) allowing customer retry",
                    order.getOrderId(), payment.getAttemptNo(), maxAttempts);
        }
    }

    private void emitOrderCancelledEvent(Order order, String reasonCode, Instant now) {
        try {
            Map<String, Object> payload = new HashMap<>();
            payload.put("orderId", order.getOrderId());
            payload.put("orderNumber", order.getOrderNumber());
            payload.put("userId", order.getUserId());
            payload.put("buyerId", order.getUserId());
            payload.put("reason", reasonCode);
            payload.put("cancelledAt", now.toString());

            OutboxEvent outboxEvent = OutboxEvent.builder()
                    .id(UUID.randomUUID())
                    .eventType("order.cancelled.v1")
                    .aggregateType("ORDER")
                    .aggregateId(order.getOrderId())
                    .payload(objectMapper.writeValueAsString(payload))
                    .createdAt(now)
                    .build();

            outboxEventRepository.save(outboxEvent);
            log.info("Emitted order.cancelled.v1 outbox event [{}] for order [{}]",
                    outboxEvent.getId(), order.getOrderId());
        } catch (Exception e) {
            log.error("Failed to create order.cancelled.v1 outbox event for order [{}]: {}",
                    order.getOrderId(), e.getMessage());
        }
    }
}
