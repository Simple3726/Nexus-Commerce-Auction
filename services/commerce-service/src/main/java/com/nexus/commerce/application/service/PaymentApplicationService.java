package com.nexus.commerce.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.application.port.out.AuctionDepositClientPort;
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
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentApplicationService {

    private final PaymentRepository paymentRepository;
    private final PaymentCallbackRepository paymentCallbackRepository;
    private final PaymentGatewayFactory paymentGatewayFactory;
    private final OrderRepository orderRepository;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;
    private final FulfillmentClientPort fulfillmentClientPort;
    private final ObjectMapper objectMapper;

    @Autowired(required = false)
    private AuctionDepositClientPort auctionDepositClientPort;

    @Autowired(required = false)
    private OrderStatusEventPublisher orderStatusEventPublisher;

    public void setAuctionDepositClientPort(AuctionDepositClientPort auctionDepositClientPort) {
        this.auctionDepositClientPort = auctionDepositClientPort;
    }

    /**
     * Khởi tạo Payment Attempt và Payment Session qua Payment Gateway cho một đơn hàng.
     */
    public PaymentSessionResult initiatePayment(Order order, String clientIp, String paymentMethod) {
        if (order == null || order.getOrderId() == null) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order is required to initiate payment");
        }

        if (order.getStatus() == OrderStatus.PAID) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_ALREADY_PAID, "Order has already been paid");
        }
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_CANCELLED, "Cannot pay for a cancelled order");
        }
        Instant now = Instant.now();
        if (order.getPaymentDeadlineAt() != null && now.isAfter(order.getPaymentDeadlineAt())) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_PAYMENT_EXPIRED,
                    "Đơn hàng đã hết thời hạn thanh toán");
        }

        PaymentProvider provider = PaymentProvider.VNPAY;
        PaymentGatewayStrategy strategy = paymentGatewayFactory.getGateway(provider);
        BigDecimal payableAmount = resolveGatewayPayableAmount(order);

        // Kiểm tra attempt trước đó (nếu có)
        Optional<Payment> latestPaymentOpt = paymentRepository.findLatestByOrderId(order.getOrderId());
        if (latestPaymentOpt.isPresent()) {
            Payment latest = latestPaymentOpt.get();
            if (latest.isSucceeded()) {
                throw new BusinessException(CommerceErrorCode.COMMERCE_PAYMENT_ALREADY_SUCCEEDED);
            }
            if (latest.getStatus() == PaymentStatus.PENDING
                    && latest.getExpiresAt() != null
                    && latest.getExpiresAt().isAfter(Instant.now())
                    && (latest.getAmount() == null || latest.getAmount().compareTo(payableAmount) == 0)) {
                log.info("Reusing active payment attempt [{}] for order [{}]", latest.getAttemptNo(), order.getOrderNumber());
                return strategy.createPaymentSession(latest, order.getOrderNumber(), clientIp);
            }
            if (latest.getAttemptNo() >= 3) {
                log.warn("Max payment attempts (3) reached for order [{}]", order.getOrderNumber());
                throw new BusinessException(CommerceErrorCode.COMMERCE_PAYMENT_MAX_ATTEMPTS_EXCEEDED);
            }
        }

        int nextAttempt = latestPaymentOpt.map(p -> p.getAttemptNo() + 1).orElse(1);
        String paymentIdempKey = "pay-" + order.getOrderId() + "-att-" + nextAttempt;

        Instant defaultExpiresAt = now.plus(15, java.time.temporal.ChronoUnit.MINUTES);
        Instant cappedExpiresAt = (order.getPaymentDeadlineAt() != null && order.getPaymentDeadlineAt().isBefore(defaultExpiresAt))
                ? order.getPaymentDeadlineAt()
                : defaultExpiresAt;

        Payment payment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(order.getOrderId())
                .idempotencyKey(paymentIdempKey)
                .provider(provider.name())
                .method(paymentMethod != null ? paymentMethod : "VNPAY")
                .attemptNo(nextAttempt)
                .status(PaymentStatus.PENDING)
                .amount(payableAmount)
                .currency(order.getCurrency() != null ? order.getCurrency() : "VND")
                .expiresAt(cappedExpiresAt)
                .createdAt(now)
                .updatedAt(now)
                .build();

        PaymentSessionResult sessionResult = strategy.createPaymentSession(payment, order.getOrderNumber(), clientIp);

        payment.setProviderRef(sessionResult.getProviderRef());
        if (sessionResult.getExpiresAt() != null && sessionResult.getExpiresAt().isBefore(cappedExpiresAt)) {
            payment.setExpiresAt(sessionResult.getExpiresAt());
        }
        paymentRepository.save(payment);

        log.info("Initialized payment attempt [{}] for order [{}] via [{}]",
                nextAttempt, order.getOrderNumber(), provider);

        return sessionResult;
    }

    /**
     * Xử lý VNPay Server-to-Server IPN Webhook một cách an toàn và Idempotent.
     */
    @Transactional
    public Map<String, String> processVnPayIpn(Map<String, String> params) {
        log.info("Processing VNPAY IPN callback with params: {}", params.keySet());

        PaymentGatewayStrategy strategy = paymentGatewayFactory.getGateway(PaymentProvider.VNPAY);
        WebhookVerificationResult verification = strategy.verifyWebhook(params);

        if (!verification.isValid()) {
            log.warn("Invalid VNPAY IPN signature");
            return Map.of("RspCode", "97", "Message", "Invalid Checksum");
        }

        String txnNo = params.get("vnp_TransactionNo");
        String txnRef = params.get("vnp_TxnRef");

        // 1. Idempotency check qua payment_callback
        if (txnNo != null && !txnNo.isBlank() && paymentCallbackRepository.existsByProviderAndProviderEventId("VNPAY", txnNo)) {
            log.info("VNPAY IPN txnNo [{}] already processed. Returning Confirm Success idempotently.", txnNo);
            return Map.of("RspCode", "00", "Message", "Confirm Success");
        }

        // 2. Tìm Payment theo txnRef
        Optional<Payment> paymentOpt = paymentRepository.findByProviderAndProviderRef("VNPAY", txnRef);
        if (paymentOpt.isEmpty()) {
            log.warn("Payment not found for providerRef [{}]", txnRef);
            return Map.of("RspCode", "01", "Message", "Order Not Found");
        }

        Payment payment = paymentOpt.get();

        // 3. Kiểm tra Amount
        try {
            long vnpAmount = Long.parseLong(params.getOrDefault("vnp_Amount", "0"));
            BigDecimal expectedAmount = payment.getAmount().multiply(BigDecimal.valueOf(100));
            if (expectedAmount.compareTo(BigDecimal.valueOf(vnpAmount)) != 0) {
                log.warn("Payment amount mismatch for ref [{}]: expected={}, received={}",
                        txnRef, expectedAmount, vnpAmount);
                return Map.of("RspCode", "04", "Message", "Invalid Amount");
            }
        } catch (NumberFormatException ex) {
            return Map.of("RspCode", "04", "Message", "Invalid Amount Format");
        }

        // 4. Kiểm tra xem Payment đã hoàn tất trước đó chưa
        if (payment.getStatus() == PaymentStatus.SUCCEEDED) {
            log.info("Payment [{}] already SUCCEEDED", payment.getPaymentId());
            return Map.of("RspCode", "02", "Message", "Order already confirmed");
        }

        // 5. Ghi nhận PaymentCallback để bảo đảm Idempotency
        String rawPayload = toJson(params);
        PaymentCallback callback = PaymentCallback.builder()
                .callbackId(UUID.randomUUID())
                .paymentId(payment.getPaymentId())
                .provider("VNPAY")
                .providerEventId(txnNo != null ? txnNo : txnRef)
                .eventType("IPN")
                .payload(rawPayload)
                .receivedAt(Instant.now())
                .processedAt(Instant.now())
                .build();
        try {
            paymentCallbackRepository.save(callback);
        } catch (org.springframework.dao.DataIntegrityViolationException ex) {
            log.info("Concurrent duplicate VNPAY IPN callback [{}] caught. Returning Confirm Success idempotently.", txnNo);
            return Map.of("RspCode", "00", "Message", "Confirm Success");
        }

        // 6. Cập nhật trạng thái
        Instant now = Instant.now();
        if (verification.isSuccess()) {
            payment.setStatus(PaymentStatus.SUCCEEDED);
            payment.setPaidAt(now);
            payment.setUpdatedAt(now);
            paymentRepository.save(payment);

            // Cập nhật Order sang PAID
            Optional<Order> orderOpt = orderRepository.findById(payment.getOrderId());
            if (orderOpt.isPresent()) {
                Order order = orderOpt.get();
                order.setStatus(OrderStatus.PAID);
                order.setPaidAt(now);
                order.setUpdatedAt(now);
                orderRepository.save(order);

                OrderStatusHistory history = OrderStatusHistory.builder()
                        .historyId(UUID.randomUUID())
                        .orderId(order.getOrderId())
                        .oldStatus(OrderStatus.PENDING_PAYMENT.name())
                        .newStatus(OrderStatus.PAID.name())
                        .changedBy(order.getUserId())
                        .changedAt(now)
                        .note("Payment confirmed via VNPay txn " + txnNo)
                        .build();
                orderStatusHistoryRepository.save(history);

                if (orderStatusEventPublisher != null) {
                    orderStatusEventPublisher.publish(order, OrderStatus.PENDING_PAYMENT, OrderStatus.PAID, "BUYER", "Thanh toán VNPAY thành công");
                }

                log.info("Order [{}] successfully transitioned to PAID", order.getOrderNumber());
            }

            // Commit reservation với Fulfillment (decoupled from payment transaction rollback)
            try {
                fulfillmentClientPort.commitReservation(null, payment.getOrderId(), txnRef);
            } catch (Exception ex) {
                log.error("Failed to commit fulfillment reservation for paid order {}: {}. Logged for reconciliation.",
                        payment.getOrderId(), ex.getMessage());
            }

            return Map.of("RspCode", "00", "Message", "Confirm Success");
        } else {
            payment.setStatus(PaymentStatus.FAILED);
            payment.setFailureCode(verification.getResponseCode());
            payment.setFailureReason("VNPay payment failed with code " + verification.getResponseCode());
            payment.setUpdatedAt(now);
            paymentRepository.save(payment);

            log.warn("Payment [{}] marked as FAILED with code [{}]", payment.getPaymentId(), verification.getResponseCode());
            return Map.of("RspCode", "00", "Message", "Confirm Success");
        }
    }

    private BigDecimal resolveGatewayPayableAmount(Order order) {
        BigDecimal total = order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO;
        if (order.getAuctionId() == null || order.getUserId() == null || auctionDepositClientPort == null) {
            return total;
        }
        BigDecimal held = auctionDepositClientPort.getHeldDepositAmount(order.getAuctionId(), order.getUserId());
        if (held == null || held.compareTo(BigDecimal.ZERO) <= 0) {
            return total;
        }
        BigDecimal remaining = total.subtract(held);
        return remaining.compareTo(BigDecimal.ZERO) > 0 ? remaining : total;
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (JsonProcessingException e) {
            return String.valueOf(obj);
        }
    }
}

