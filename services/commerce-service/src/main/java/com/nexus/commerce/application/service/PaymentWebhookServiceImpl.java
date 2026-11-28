package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.PaymentReturnResponse;
import com.nexus.commerce.application.dto.VnPayIpnResponse;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.model.Invoice;
import com.nexus.commerce.domain.model.InvoiceStatus;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentCallback;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.domain.model.Refund;
import com.nexus.commerce.domain.repository.InvoiceRepository;
import com.nexus.commerce.domain.repository.OrderItemRepository;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import com.nexus.commerce.domain.repository.PaymentCallbackRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.commerce.domain.repository.RefundRepository;
import com.nexus.commerce.infrastructure.gateway.PaymentGatewayFactory;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentWebhookServiceImpl implements PaymentWebhookService {

    private static final String VNPAY_PROVIDER = "VNPAY";
    private static final Duration LOCK_TTL = Duration.ofSeconds(30);
    private final Map<String, Instant> localLockStore = new ConcurrentHashMap<>();

    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final PaymentCallbackRepository paymentCallbackRepository;
    private final InvoiceRepository invoiceRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;
    private final RefundRepository refundRepository;
    private final PaymentGatewayFactory paymentGatewayFactory;
    private final org.springframework.data.redis.core.StringRedisTemplate stringRedisTemplate;
    private final ObjectMapper objectMapper;

    @Autowired(required = false)
    private OrderItemRepository orderItemRepository;

    @Autowired(required = false)
    private FulfillmentClientPort fulfillmentClientPort;

    @Autowired(required = false)
    private OrderStatusEventPublisher orderStatusEventPublisher;

    @Override
    @Transactional
    public VnPayIpnResponse handleVnPayIpn(Map<String, String> queryParams) {
        log.info("Processing VNPAY IPN webhook with params: {}", queryParams.keySet());

        // 1. Kiểm tra toàn vẹn chữ ký HMAC-SHA512
        PaymentGatewayStrategy vnpay = paymentGatewayFactory.getGateway(PaymentProvider.VNPAY);
        WebhookVerificationResult verifyResult = vnpay.verifyWebhook(queryParams);

        if (!verifyResult.isValid()) {
            log.warn("VNPAY IPN invalid checksum signature: params={}", queryParams);
            recordCallbackAudit(null, queryParams.get("vnp_TransactionNo"), queryParams, "Invalid Checksum");
            return VnPayIpnResponse.invalidChecksum();
        }

        String providerRef = queryParams.get("vnp_TxnRef");
        String transactionNo = queryParams.get("vnp_TransactionNo");
        String responseCode = queryParams.get("vnp_ResponseCode");
        String transactionStatus = queryParams.get("vnp_TransactionStatus");
        String amountStr = queryParams.get("vnp_Amount");

        if (providerRef == null || providerRef.isBlank()) {
            log.warn("VNPAY IPN missing vnp_TxnRef");
            return VnPayIpnResponse.orderNotFound();
        }

        // 2. Khóa phân tán Redis ngắn hạn (SETNX, TTL 30s) chống Race Condition, fallback in-memory khi Redis offline
        String lockKey = "lock:payment:ipn:" + providerRef;
        if (!acquireDistributedLock(lockKey)) {
            log.warn("Concurrent IPN request detected for providerRef [{}], lock already held", providerRef);
            return VnPayIpnResponse.orderAlreadyConfirmed();
        }

        try {
            // 3. Tìm giao dịch Payment theo providerRef ({orderNumber}_A{attemptNo})
            Optional<Payment> paymentOpt = paymentRepository.findByProviderAndProviderRef(VNPAY_PROVIDER, providerRef);
            if (paymentOpt.isEmpty()) {
                log.warn("Payment not found for VNPAY providerRef [{}]", providerRef);
                recordCallbackAudit(null, transactionNo, queryParams, "Order Not Found for providerRef: " + providerRef);
                return VnPayIpnResponse.orderNotFound();
            }

            Payment payment = paymentOpt.get();

            // 4. Kiểm tra Idempotency: Nếu giao dịch đã SUCCEEDED trước đó
            if (payment.getStatus() == PaymentStatus.SUCCEEDED) {
                log.info("Payment [{}] already succeeded. Idempotent IPN confirmed.", payment.getPaymentId());
                return VnPayIpnResponse.orderAlreadyConfirmed();
            }

            // 5. Đối chiếu số tiền giao dịch: vnp_Amount / 100 == payment.amount
            if (amountStr == null || !isValidAmount(amountStr, payment.getAmount())) {
                log.warn("VNPAY IPN invalid amount for payment [{}]: expected [{}], received raw [{}]",
                        payment.getPaymentId(), payment.getAmount(), amountStr);
                recordCallbackAudit(payment.getPaymentId(), transactionNo, queryParams, "Invalid Amount: " + amountStr);
                return VnPayIpnResponse.invalidAmount();
            }

            // 6. Thực thi cập nhật trạng thái trong Local ACID Transaction (< 15ms)
            executeSynchronousIpnTransaction(payment, transactionNo, responseCode, transactionStatus, queryParams);

            log.info("VNPAY IPN successfully processed for payment [{}]", payment.getPaymentId());
            return VnPayIpnResponse.success();

        } catch (Exception e) {
            log.error("Error processing VNPAY IPN for providerRef [{}]: {}", providerRef, e.getMessage(), e);
            // Catch-block eviction: Xóa khóa Redis để cho phép VNPAY có thể retry gửi lại sau khi DB rollback
            releaseDistributedLock(lockKey);
            return VnPayIpnResponse.unknownError(e.getMessage());
        }
    }

    private boolean acquireDistributedLock(String lockKey) {
        if (stringRedisTemplate != null) {
            try {
                Boolean lockAcquired = stringRedisTemplate.opsForValue().setIfAbsent(lockKey, "LOCKED", LOCK_TTL);
                return !Boolean.FALSE.equals(lockAcquired);
            } catch (Exception ex) {
                log.warn("Redis unavailable for payment lock [{}], falling back to in-memory lock: {}",
                        lockKey, ex.getMessage());
            }
        }
        Instant now = Instant.now();
        Instant expiresAt = now.plus(LOCK_TTL);
        Instant existing = localLockStore.compute(lockKey, (k, prev) -> (prev == null || prev.isBefore(now)) ? expiresAt : prev);
        return expiresAt.equals(existing);
    }

    private void releaseDistributedLock(String lockKey) {
        localLockStore.remove(lockKey);
        if (stringRedisTemplate != null) {
            try {
                stringRedisTemplate.delete(lockKey);
            } catch (Exception ex) {
                log.debug("Redis unavailable while releasing lock [{}]: {}", lockKey, ex.getMessage());
            }
        }
    }

    @Override
    @Transactional
    public PaymentReturnResponse handleVnPayReturn(Map<String, String> queryParams) {
        log.info("Handling VNPAY browser return redirect: {}", queryParams.keySet());

        PaymentGatewayStrategy vnpay = paymentGatewayFactory.getGateway(PaymentProvider.VNPAY);
        WebhookVerificationResult verifyResult = vnpay.verifyWebhook(queryParams);

        String providerRef = queryParams.get("vnp_TxnRef");
        String responseCode = queryParams.get("vnp_ResponseCode");
        String transactionNo = queryParams.get("vnp_TransactionNo");
        String transactionStatus = queryParams.get("vnp_TransactionStatus");
        String rawAmount = queryParams.get("vnp_Amount");

        BigDecimal fallbackAmount = BigDecimal.ZERO;
        if (rawAmount != null && !rawAmount.isBlank()) {
            try {
                fallbackAmount = new BigDecimal(rawAmount).divide(BigDecimal.valueOf(100));
            } catch (Exception ignored) {}
        }

        if (!verifyResult.isValid()) {
            log.warn("VNPAY Return URL invalid checksum for providerRef [{}]", providerRef);
            return PaymentReturnResponse.builder()
                    .providerRef(providerRef)
                    .amount(fallbackAmount)
                    .success(false)
                    .responseCode(responseCode != null ? responseCode : "99")
                    .message("Invalid Checksum from VNPAY Return URL")
                    .build();
        }

        Optional<Payment> paymentOpt = paymentRepository.findByProviderAndProviderRef(VNPAY_PROVIDER, providerRef);
        if (paymentOpt.isEmpty()) {
            boolean isCodeSuccess = "00".equals(responseCode);
            String derivedOrderNum = providerRef != null && providerRef.contains("_")
                    ? providerRef.substring(0, providerRef.lastIndexOf('_'))
                    : (providerRef != null ? providerRef : "ORDER");
            return PaymentReturnResponse.builder()
                    .orderNumber(derivedOrderNum)
                    .providerRef(providerRef)
                    .amount(fallbackAmount)
                    .status(isCodeSuccess ? PaymentStatus.SUCCEEDED : PaymentStatus.FAILED)
                    .success(isCodeSuccess)
                    .responseCode(responseCode != null ? responseCode : (isCodeSuccess ? "00" : "99"))
                    .message(isCodeSuccess ? "Payment completed successfully" : "Payment failed or order not found")
                    .build();
        }

        Payment payment = paymentOpt.get();
        if (payment.getStatus() == PaymentStatus.PENDING) {
            log.info("Payment [{}] is still PENDING upon Return URL arrival; executing synchronous confirmation", payment.getPaymentId());
            handleVnPayIpn(queryParams);
            payment = paymentRepository.findById(payment.getPaymentId()).orElse(payment);
        }

        Optional<Order> orderOpt = orderRepository.findById(payment.getOrderId());
        String orderNumber = orderOpt.map(Order::getOrderNumber).orElse("UNKNOWN");

        boolean isSuccess = "00".equals(responseCode) && payment.getStatus() == PaymentStatus.SUCCEEDED;

        return PaymentReturnResponse.builder()
                .orderId(payment.getOrderId())
                .orderNumber(orderNumber)
                .providerRef(providerRef)
                .amount(payment.getAmount() != null ? payment.getAmount() : fallbackAmount)
                .status(payment.getStatus())
                .success(isSuccess)
                .responseCode(responseCode != null ? responseCode : (isSuccess ? "00" : "99"))
                .message(isSuccess ? "Payment completed successfully" : "Payment failed or cancelled by user")
                .build();
    }

    /**
     * Thực thi cập nhật dữ liệu toàn vẹn trong 1 Local ACID Transaction duy nhất của PostgreSQL.
     */
    @Transactional
    public void executeSynchronousIpnTransaction(
            Payment payment,
            String transactionNo,
            String responseCode,
            String transactionStatus,
            Map<String, String> queryParams) {

        // Lưu bản ghi kiểm toán payment_callback
        recordCallbackAudit(payment.getPaymentId(), transactionNo, queryParams, null);

        boolean isPaymentSuccess = "00".equals(responseCode) && "00".equals(transactionStatus);
        Instant now = Instant.now();

        if (isPaymentSuccess) {
            Order order = orderRepository.findByIdForUpdate(payment.getOrderId())
                    .orElseThrow(() -> new IllegalStateException("Order not found for payment: " + payment.getPaymentId()));

            // Safeguard 1 (Double Payment Protection): Đơn hàng ĐÃ ĐƯỢC THANH TOÁN (PAID) bởi một lần thử khác (ví dụ khách mở 2 tab A1 và A2 và thanh toán cả 2)
            if (order.getStatus() == OrderStatus.PAID) {
                log.warn("Duplicate payment detected! Payment [{}] (attempt {}) succeeded for already PAID order [{}]. Auto-creating Refund record.",
                        payment.getPaymentId(), payment.getAttemptNo(), order.getOrderId());

                payment.setStatus(PaymentStatus.SUCCEEDED);
                payment.setPaidAt(now);
                payment.setFailureReason("Duplicate payment: Order already paid by another attempt. Auto-refund initiated.");
                payment.setUpdatedAt(now);
                paymentRepository.save(payment);

                Refund refund = Refund.builder()
                        .refundId(UUID.randomUUID())
                        .paymentId(payment.getPaymentId())
                        .orderId(order.getOrderId())
                        .amount(payment.getAmount())
                        .currency(payment.getCurrency())
                        .reason("Auto-refund: Duplicate payment for already PAID order (" + order.getOrderNumber() + ")")
                        .status("PENDING")
                        .createdAt(now)
                        .updatedAt(now)
                        .build();
                refundRepository.save(refund);
                return;
            }

            // Safeguard 2 (Late Payment Protection): Đơn hàng ĐÃ BỊ HỦY trước đó (ví dụ Worker quét hủy sau khi hết hạn)
            // nhưng khách đã thanh toán tiền bên ngân hàng ở giây cuối.
            if (order.getStatus() == OrderStatus.CANCELLED) {
                log.warn("Payment succeeded for already CANCELLED order [{}]. Auto-creating Refund record.",
                        order.getOrderId());

                payment.setStatus(PaymentStatus.SUCCEEDED);
                payment.setPaidAt(now);
                payment.setUpdatedAt(now);
                paymentRepository.save(payment);

                Refund refund = Refund.builder()
                        .refundId(UUID.randomUUID())
                        .paymentId(payment.getPaymentId())
                        .orderId(order.getOrderId())
                        .amount(payment.getAmount())
                        .currency(payment.getCurrency())
                        .reason("Auto-refund: Customer paid after order expiration/cancellation")
                        .status("PENDING")
                        .createdAt(now)
                        .updatedAt(now)
                        .build();
                refundRepository.save(refund);
                return;
            }

            // Trường hợp thông thường: Cập nhật Payment -> SUCCEEDED, Order -> PAID
            payment.setStatus(PaymentStatus.SUCCEEDED);
            payment.setPaidAt(now);
            payment.setUpdatedAt(now);
            paymentRepository.save(payment);

            // Hủy toàn bộ các phiên PENDING khác của cùng đơn hàng (nếu khách mở nhiều tab)
            for (Payment sibling : paymentRepository.findAllByOrderId(order.getOrderId())) {
                if (!sibling.getPaymentId().equals(payment.getPaymentId())
                        && sibling.getStatus() == PaymentStatus.PENDING) {
                    sibling.setStatus(PaymentStatus.CANCELLED);
                    sibling.setFailureCode("SUPERSEDED_BY_PAID_ATTEMPT");
                    sibling.setFailureReason("Cancelled because order was paid by attempt " + payment.getAttemptNo());
                    sibling.setUpdatedAt(now);
                    paymentRepository.save(sibling);
                }
            }

            order.setStatus(OrderStatus.PAID);
            order.setPaidAt(now);
            order.setUpdatedAt(now);
            orderRepository.save(order);

            // Safe commit reservation with fulfillment-service
            if (fulfillmentClientPort != null) {
                try {
                    UUID reservationLookupId = order.getCheckoutId() != null
                            ? order.getCheckoutId()
                            : order.getAuctionId();
                    fulfillmentClientPort.commitReservation(reservationLookupId, order.getOrderId(), transactionNo);
                } catch (Exception ex) {
                    log.warn("Fulfillment commitReservation safe notice for order [{}]: {}", order.getOrderId(), ex.getMessage());
                }
            }

            // Ghi nhật ký lịch sử trạng thái đơn hàng
            OrderStatusHistory history = OrderStatusHistory.builder()
                    .historyId(UUID.randomUUID())
                    .orderId(order.getOrderId())
                    .oldStatus(OrderStatus.PENDING_PAYMENT.name())
                    .newStatus(OrderStatus.PAID.name())
                    .changedAt(now)
                    .note("Payment confirmed via VNPAY IPN (TxnNo: " + transactionNo + ")")
                    .build();
            orderStatusHistoryRepository.save(history);

            if (orderStatusEventPublisher != null) {
                orderStatusEventPublisher.publish(order, OrderStatus.PENDING_PAYMENT, OrderStatus.PAID, "BUYER", "Thanh toán VNPAY thành công");
            }

            // Sinh Hóa đơn điện tử (Invoice - ISSUED) giữ nguyên tổng giá trị đơn hàng
            BigDecimal invoiceTotal = order.getTotalAmount() != null ? order.getTotalAmount() : payment.getAmount();
            Invoice invoice = Invoice.builder()
                    .invoiceId(UUID.randomUUID())
                    .orderId(order.getOrderId())
                    .invoiceNumber("INV-" + order.getOrderNumber())
                    .amount(invoiceTotal)
                    .currency(payment.getCurrency())
                    .taxAmount(order.getTaxAmount() != null ? order.getTaxAmount() : BigDecimal.ZERO)
                    .billingInfo(serializeBillingInfo(order))
                    .status(InvoiceStatus.ISSUED)
                    .issuedAt(now)
                    .createdAt(now)
                    .updatedAt(now)
                    .build();
            invoiceRepository.save(invoice);

            // Ghi Transactional Outbox Event (order.paid.v1)
            OutboxEvent outboxEvent = OutboxEvent.builder()
                    .id(UUID.randomUUID())
                    .eventType("order.paid.v1")
                    .aggregateType("ORDER")
                    .aggregateId(order.getOrderId())
                    .payload(serializeOrderPaidPayload(order, payment, transactionNo))
                    .createdAt(now)
                    .build();
            outboxEventRepository.save(outboxEvent);

            log.info("Local Transaction committed: Payment [{}], Order [{}] -> PAID, Invoice [{}], Outbox [{}]",
                    payment.getPaymentId(), order.getOrderId(), invoice.getInvoiceNumber(), outboxEvent.getId());

        } else {
            // Khách bấm hủy hoặc nhập sai OTP thẻ trên cổng VNPAY
            payment.setStatus(PaymentStatus.FAILED);
            payment.setFailureCode(responseCode);
            payment.setFailureReason("VNPAY transaction failed with response code: " + responseCode);
            payment.setUpdatedAt(now);
            paymentRepository.save(payment);

            log.info("Payment [{}] marked as FAILED with code [{}]. Order remains PENDING_PAYMENT for retry.",
                    payment.getPaymentId(), responseCode);
        }
    }

    private boolean isValidAmount(String amountStr, BigDecimal expectedAmount) {
        if (expectedAmount == null) {
            return false;
        }
        try {
            BigDecimal rawAmount = new BigDecimal(amountStr);
            BigDecimal ipnAmount = rawAmount.divide(BigDecimal.valueOf(100));
            return ipnAmount.compareTo(expectedAmount) == 0;
        } catch (Exception e) {
            return false;
        }
    }

    private void recordCallbackAudit(UUID paymentId, String providerEventId, Map<String, String> queryParams, String error) {
        try {
            String payloadJson = objectMapper.writeValueAsString(queryParams);
            String resolvedEventId = resolveUniqueProviderEventId(providerEventId, queryParams);
            PaymentCallback callback = PaymentCallback.builder()
                    .callbackId(UUID.randomUUID())
                    .paymentId(paymentId)
                    .provider(VNPAY_PROVIDER)
                    .providerEventId(resolvedEventId)
                    .eventType("IPN")
                    .payload(payloadJson)
                    .receivedAt(Instant.now())
                    .processedAt(Instant.now())
                    .processError(error)
                    .build();
            paymentCallbackRepository.save(callback);
        } catch (Exception e) {
            log.error("Failed to record callback audit log: {}", e.getMessage());
        }
    }

    private String resolveUniqueProviderEventId(String providerEventId, Map<String, String> queryParams) {
        String trimmed = providerEventId != null ? providerEventId.trim() : "";
        if (trimmed.isEmpty() || "0".equals(trimmed) || "00000000".equals(trimmed)) {
            String txnRef = queryParams != null ? queryParams.getOrDefault("vnp_TxnRef", "UNKNOWN") : "UNKNOWN";
            return truncateEventId(txnRef + ":" + UUID.randomUUID().toString().substring(0, 8));
        }
        String candidate = truncateEventId(trimmed);
        if (paymentCallbackRepository != null
                && paymentCallbackRepository.existsByProviderAndProviderEventId(VNPAY_PROVIDER, candidate)) {
            return truncateEventId(trimmed + ":retry-" + UUID.randomUUID().toString().substring(0, 8));
        }
        return candidate;
    }

    private String truncateEventId(String value) {
        if (value == null) {
            return UUID.randomUUID().toString();
        }
        return value.length() <= 100 ? value : value.substring(0, 100);
    }

    private String serializeBillingInfo(Order order) {
        try {
            Map<String, Object> info = new HashMap<>();
            info.put("orderNumber", order.getOrderNumber());
            info.put("userId", order.getUserId());
            info.put("shippingAddress", order.getShippingAddress());
            info.put("subtotal", order.getSubtotal());
            info.put("taxAmount", order.getTaxAmount());
            info.put("shippingFee", order.getShippingFee());
            info.put("totalAmount", order.getTotalAmount());
            return objectMapper.writeValueAsString(info);
        } catch (Exception e) {
            return "{}";
        }
    }

    private String serializeOrderPaidPayload(Order order, Payment payment, String transactionNo) {
        try {
            Map<String, Object> payload = new HashMap<>();
            payload.put("orderId", order.getOrderId());
            payload.put("orderNumber", order.getOrderNumber());
            payload.put("userId", order.getUserId());
            if (order.getCheckoutId() != null) {
                payload.put("checkoutId", order.getCheckoutId());
            }
            if (order.getSource() != null) {
                payload.put("source", order.getSource());
            }
            if (order.getAuctionId() != null) {
                payload.put("auctionId", order.getAuctionId());
            }
            BigDecimal orderTotal = order.getTotalAmount() != null ? order.getTotalAmount() : payment.getAmount();
            payload.put("paymentId", payment.getPaymentId());
            payload.put("provider", VNPAY_PROVIDER);
            payload.put("providerRef", payment.getProviderRef());
            payload.put("transactionNo", transactionNo);
            payload.put("totalAmount", orderTotal);
            payload.put("paidGatewayAmount", payment.getAmount());
            payload.put("currency", payment.getCurrency());
            payload.put("paidAt", payment.getPaidAt() != null ? payment.getPaidAt().toString() : null);
            if (order.getAuctionId() != null
                    && payment.getAmount() != null
                    && orderTotal.compareTo(payment.getAmount()) > 0) {
                payload.put("depositOffsetPending", true);
                payload.put("depositOffsetAmount", orderTotal.subtract(payment.getAmount()));
            }

            if (orderItemRepository != null) {
                try {
                    List<OrderItem> items = orderItemRepository.findByOrderId(order.getOrderId());
                    if (items != null && !items.isEmpty()) {
                        Set<String> sellerIds = new LinkedHashSet<>();
                        List<Map<String, Object>> itemMaps = items.stream().map(it -> {
                            Map<String, Object> m = new HashMap<>();
                            m.put("skuId", it.getSkuId());
                            m.put("quantity", it.getQuantity());
                            m.put("unitPrice", it.getUnitPrice());
                            if (it.getSellerId() != null) {
                                m.put("sellerId", it.getSellerId().toString());
                                sellerIds.add(it.getSellerId().toString());
                            }
                            return m;
                        }).toList();
                        payload.put("items", itemMaps);
                        if (!sellerIds.isEmpty()) {
                            payload.put("sellerIds", new ArrayList<>(sellerIds));
                            if (sellerIds.size() == 1) {
                                payload.put("sellerId", sellerIds.iterator().next());
                            }
                        }
                    }
                } catch (Exception e) {
                    log.warn("Could not attach order items to order.paid.v1 payload: {}", e.getMessage());
                }
            }

            return objectMapper.writeValueAsString(payload);
        } catch (Exception e) {
            log.error("Failed to serialize order.paid.v1 payload: {}", e.getMessage(), e);
            return "{}";
        }
    }
}
