package com.nexus.commerce.infrastructure.worker;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.service.OrderStatusEventPublisher;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.domain.repository.OrderItemRepository;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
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
 * Đánh dấu Payment là EXPIRED. Nếu đơn hàng không còn phiên PENDING hợp lệ nào
 * và đã đạt tối đa số lần thử (attempt >= 3) hoặc đã quá thời hạn của lần thử mới nhất
 * cộng ân hạn (latestPayment.expiresAt + gracePeriod), worker sẽ hủy đơn (CANCELLED)
 * và phát sự kiện outbox order.cancelled.v1 kèm danh sách items để hoàn trả tồn kho.
 */
@Slf4j
@Component
public class PaymentExpiryWorker {

    private static final int ORDER_BATCH_SIZE = 100;

    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final ObjectMapper objectMapper;
    private final boolean expiryEnabled;
    private final int gracePeriodMinutes;
    private final int maxAttempts;
    private final int orderPaymentTimeoutMinutes;

    @Autowired(required = false)
    private OrderStatusEventPublisher orderStatusEventPublisher;

    @Autowired
    public PaymentExpiryWorker(
            PaymentRepository paymentRepository,
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            OrderStatusHistoryRepository orderStatusHistoryRepository,
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            @Value("${nexus.payment.expiry-enabled:true}") boolean expiryEnabled,
            @Value("${nexus.payment.grace-period-minutes:2}") int gracePeriodMinutes,
            @Value("${nexus.payment.max-attempts:3}") int maxAttempts,
            @Value("${nexus.payment.order-timeout-minutes:15}") int orderPaymentTimeoutMinutes) {
        this.paymentRepository = paymentRepository;
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.orderStatusHistoryRepository = orderStatusHistoryRepository;
        this.outboxEventRepository = outboxEventRepository;
        this.objectMapper = objectMapper;
        this.expiryEnabled = expiryEnabled;
        this.gracePeriodMinutes = gracePeriodMinutes;
        this.maxAttempts = maxAttempts;
        this.orderPaymentTimeoutMinutes = orderPaymentTimeoutMinutes > 0 ? orderPaymentTimeoutMinutes : 15;
    }

    public PaymentExpiryWorker(
            PaymentRepository paymentRepository,
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            OrderStatusHistoryRepository orderStatusHistoryRepository,
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            boolean expiryEnabled,
            int gracePeriodMinutes,
            int maxAttempts) {
        this(
                paymentRepository,
                orderRepository,
                orderItemRepository,
                orderStatusHistoryRepository,
                outboxEventRepository,
                objectMapper,
                expiryEnabled,
                gracePeriodMinutes,
                maxAttempts,
                15
        );
    }

    public PaymentExpiryWorker(
            PaymentRepository paymentRepository,
            OrderRepository orderRepository,
            OrderStatusHistoryRepository orderStatusHistoryRepository,
            OutboxEventRepository outboxEventRepository,
            ObjectMapper objectMapper,
            boolean expiryEnabled,
            int gracePeriodMinutes,
            int maxAttempts) {
        this(
                paymentRepository,
                orderRepository,
                null,
                orderStatusHistoryRepository,
                outboxEventRepository,
                objectMapper,
                expiryEnabled,
                gracePeriodMinutes,
                maxAttempts
        );
    }

    @Scheduled(fixedDelayString = "${nexus.payment.expiry-ms:60000}")
    @Transactional
    public void expirePendingPayments() {
        if (!expiryEnabled) {
            return;
        }

        Instant now = Instant.now();
        List<Payment> expiredPayments = paymentRepository.findPendingExpired(now);
        if (expiredPayments != null && !expiredPayments.isEmpty()) {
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

        cancelExpiredPendingCartOrders(now);
    }

    public void cancelExpiredPendingCartOrders(Instant now) {
        List<Order> expiredOrders = orderRepository.findExpiredPendingCartOrders(now, ORDER_BATCH_SIZE);
        if (expiredOrders != null && !expiredOrders.isEmpty()) {
            log.info("Found [{}] CART order(s) past paymentDeadlineAt to auto-cancel", expiredOrders.size());
            for (Order order : expiredOrders) {
                try {
                    cancelExpiredOrder(order.getOrderId(), now,
                            "Order auto-cancelled: Payment timeout window expired (" + orderPaymentTimeoutMinutes + " minutes)");
                } catch (Exception e) {
                    log.error("Failed to auto-cancel expired order [{}]: {}",
                            order.getOrderId(), e.getMessage(), e);
                }
            }
        }

        Instant legacyThreshold = now.minus(orderPaymentTimeoutMinutes, ChronoUnit.MINUTES);
        List<Order> legacyExpiredOrders = orderRepository.findLegacyExpiredPendingCartOrders(legacyThreshold, ORDER_BATCH_SIZE);
        if (legacyExpiredOrders != null && !legacyExpiredOrders.isEmpty()) {
            log.info("Found [{}] legacy pending CART order(s) created before [{}] to auto-cancel",
                    legacyExpiredOrders.size(), legacyThreshold);
            for (Order order : legacyExpiredOrders) {
                try {
                    cancelExpiredOrder(order.getOrderId(), now,
                            "Order auto-cancelled: Legacy pending payment order expired");
                } catch (Exception e) {
                    log.error("Failed to auto-cancel legacy expired order [{}]: {}",
                            order.getOrderId(), e.getMessage(), e);
                }
            }
        }
    }

    @Transactional
    public void cancelExpiredOrder(UUID orderId, Instant now, String cancellationReason) {
        if (orderId == null) {
            return;
        }
        Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
        if (order == null || order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            return;
        }

        List<Payment> payments = paymentRepository.findAllByOrderId(order.getOrderId());
        boolean hasSucceededPayment = payments != null && payments.stream()
                .anyMatch(p -> p.getStatus() == PaymentStatus.SUCCEEDED);
        if (hasSucceededPayment) {
            return;
        }

        if (payments != null) {
            for (Payment p : payments) {
                if (p.getStatus() == PaymentStatus.PENDING) {
                    p.setStatus(PaymentStatus.EXPIRED);
                    p.setFailureCode("EXPIRED");
                    p.setFailureReason("Order payment deadline expired");
                    p.setUpdatedAt(now);
                    paymentRepository.save(p);
                }
            }
        }

        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledAt(now);
        order.setCancelReason(cancellationReason);
        order.setUpdatedAt(now);
        orderRepository.save(order);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(order.getOrderId())
                .oldStatus(OrderStatus.PENDING_PAYMENT.name())
                .newStatus(OrderStatus.CANCELLED.name())
                .changedAt(now)
                .note(cancellationReason)
                .build();
        orderStatusHistoryRepository.save(history);

        emitOrderCancelledEvent(order, "PAYMENT_TIMEOUT", now);
        if (orderStatusEventPublisher != null) {
            orderStatusEventPublisher.publish(order, OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELLED, "SYSTEM", cancellationReason);
        }
        log.info("Order [{}] CANCELLED due to payment deadline expiration", order.getOrderId());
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

        // 2. Kiểm tra Order liên kết (khóa Pessimistic Write tránh race condition với lúc khách bấm thử lại hoặc IPN về)
        if (payment.getOrderId() == null) {
            return;
        }

        Order order = orderRepository.findByIdForUpdate(payment.getOrderId()).orElse(null);
        if (order == null || order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            return;
        }

        // 3. Lấy phiên thanh toán MỚI NHẤT của đơn hàng (Fix Lỗi 2: tránh hủy đơn khi khách đang nhập OTP ở lần thử mới)
        Payment latestPayment = paymentRepository.findLatestByOrderId(order.getOrderId()).orElse(payment);

        if (latestPayment.getStatus() == PaymentStatus.PENDING
                && latestPayment.getExpiresAt() != null
                && latestPayment.getExpiresAt().isAfter(now)) {
            log.info("Order [{}] has an active ongoing payment attempt [{}] (attempt {}) expiring at [{}]. Skipping order cancellation.",
                    order.getOrderId(), latestPayment.getPaymentId(), latestPayment.getAttemptNo(), latestPayment.getExpiresAt());
            return;
        }

        if (latestPayment.getStatus() == PaymentStatus.SUCCEEDED) {
            return;
        }

        // 4. Tính hạn hủy đơn dựa trên paymentDeadlineAt (nếu có) hoặc latestPayment.expiresAt + gracePeriod
        boolean reachedMaxAttempts = latestPayment.getAttemptNo() >= maxAttempts;
        boolean pastOrderDeadline;
        if (order.getPaymentDeadlineAt() != null) {
            pastOrderDeadline = !now.isBefore(order.getPaymentDeadlineAt());
        } else {
            Instant baseExpiryTime = latestPayment.getExpiresAt() != null
                    ? latestPayment.getExpiresAt()
                    : (order.getCreatedAt() != null ? order.getCreatedAt().plus(15, ChronoUnit.MINUTES) : now);
            Instant orderExpiryDeadline = baseExpiryTime.plus(gracePeriodMinutes, ChronoUnit.MINUTES);
            pastOrderDeadline = now.isAfter(orderExpiryDeadline);
        }

        if (reachedMaxAttempts || pastOrderDeadline) {
            String cancellationReason = reachedMaxAttempts
                    ? "Order auto-cancelled: Exceeded max payment attempts (" + maxAttempts + ")"
                    : "Order auto-cancelled: Payment timeout window expired";

            order.setStatus(OrderStatus.CANCELLED);
            order.setCancelledAt(now);
            order.setCancelReason(cancellationReason);
            order.setUpdatedAt(now);
            orderRepository.save(order);

            OrderStatusHistory history = OrderStatusHistory.builder()
                    .historyId(UUID.randomUUID())
                    .orderId(order.getOrderId())
                    .oldStatus(OrderStatus.PENDING_PAYMENT.name())
                    .newStatus(OrderStatus.CANCELLED.name())
                    .changedAt(now)
                    .note(cancellationReason)
                    .build();
            orderStatusHistoryRepository.save(history);

            // Bắn Outbox Event order.cancelled.v1 kèm danh sách items hoàn trả tồn kho
            emitOrderCancelledEvent(order, reachedMaxAttempts ? "MAX_ATTEMPTS_EXCEEDED" : "PAYMENT_TIMEOUT", now);
            if (orderStatusEventPublisher != null) {
                orderStatusEventPublisher.publish(order, OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELLED, "SYSTEM", cancellationReason);
            }

            log.info("Order [{}] CANCELLED due to payment expiration (reason: {})",
                    order.getOrderId(), cancellationReason);
        } else {
            log.info("Order [{}] remains in PENDING_PAYMENT (attempt {} of {}) allowing customer retry",
                    order.getOrderId(), latestPayment.getAttemptNo(), maxAttempts);
        }
    }

    private void emitOrderCancelledEvent(Order order, String reasonCode, Instant now) {
        try {
            List<OrderItem> orderItems = orderItemRepository != null
                    ? orderItemRepository.findByOrderId(order.getOrderId())
                    : List.of();

            List<Map<String, Object>> itemPayloads = orderItems.stream()
                    .map(item -> {
                        Map<String, Object> itemMap = new HashMap<>();
                        itemMap.put("orderItemId", item.getOrderItemId());
                        itemMap.put("productId", item.getProductId());
                        itemMap.put("skuId", item.getSkuId());
                        itemMap.put("variantId", item.getSkuId());
                        itemMap.put("skuCode", item.getSkuCode());
                        itemMap.put("quantity", item.getQuantity());
                        return itemMap;
                    })
                    .toList();

            Map<String, Object> payload = new HashMap<>();
            payload.put("orderId", order.getOrderId());
            payload.put("orderNumber", order.getOrderNumber());
            if (order.getCheckoutId() != null) {
                payload.put("checkoutId", order.getCheckoutId());
            }
            payload.put("userId", order.getUserId());
            payload.put("buyerId", order.getUserId());
            if (order.getSource() != null) {
                payload.put("source", order.getSource());
            }
            if (order.getAuctionId() != null) {
                payload.put("auctionId", order.getAuctionId());
            }
            payload.put("reason", reasonCode);
            payload.put("items", itemPayloads);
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
            log.info("Emitted order.cancelled.v1 outbox event [{}] for order [{}] with [{}] item(s) for stock release",
                    outboxEvent.getId(), order.getOrderId(), itemPayloads.size());
        } catch (Exception e) {
            log.error("Failed to create order.cancelled.v1 outbox event for order [{}]: {}",
                    order.getOrderId(), e.getMessage());
        }
    }
}
