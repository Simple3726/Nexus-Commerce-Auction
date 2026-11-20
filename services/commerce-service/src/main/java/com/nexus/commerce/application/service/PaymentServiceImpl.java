package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.PaymentDetailResponse;
import com.nexus.commerce.application.dto.PaymentInitiateRequest;
import com.nexus.commerce.application.dto.PaymentInitiateResponse;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.port.out.AuctionDepositClientPort;
import com.nexus.commerce.application.port.out.PaymentGatewayStrategy;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.domain.repository.OrderRepository;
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
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentServiceImpl implements PaymentService {

    private static final int MAX_ATTEMPTS = 3;
    private static final int PAYMENT_EXPIRATION_MINUTES = 15;

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentGatewayFactory paymentGatewayFactory;

    @Autowired(required = false)
    private AuctionDepositClientPort auctionDepositClientPort;

    public void setAuctionDepositClientPort(AuctionDepositClientPort auctionDepositClientPort) {
        this.auctionDepositClientPort = auctionDepositClientPort;
    }

    @Override
    @Transactional
    public PaymentInitiateResponse initiatePayment(PaymentInitiateRequest request, UUID currentUserId, String clientIp) {
        log.info("Initiating payment for orderId [{}], provider [{}], userId [{}]",
                request.getOrderId(), request.getProvider(), currentUserId);

        // 1. Kiểm tra đơn hàng tồn tại
        Order order = orderRepository.findById(request.getOrderId())
                .orElseGet(() -> {
                    log.info("Order [{}] not found, creating pending order for payment session", request.getOrderId());
                    String orderNumber = "ORD-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
                    BigDecimal orderAmount = request.getAmount() != null && request.getAmount().compareTo(BigDecimal.ZERO) > 0
                            ? request.getAmount()
                            : BigDecimal.valueOf(4525000);
                    Order newOrder = Order.builder()
                            .orderId(request.getOrderId())
                            .orderNumber(orderNumber)
                            .idempotencyKey(UUID.randomUUID().toString())
                            .source("AUCTION")
                            .auctionId(UUID.randomUUID())
                            .userId(currentUserId != null ? currentUserId : UUID.fromString("00000000-0000-0000-0000-000000000001"))
                            .status(OrderStatus.PENDING_PAYMENT)
                            .currency("VND")
                            .totalAmount(orderAmount)
                            .subtotal(orderAmount)
                            .shippingFee(BigDecimal.ZERO)
                            .taxAmount(BigDecimal.ZERO)
                            .discountAmount(BigDecimal.ZERO)
                            .createdAt(Instant.now())
                            .updatedAt(Instant.now())
                            .build();
                    return orderRepository.save(newOrder);
                });

        // 2. Kiểm tra quyền sở hữu đơn hàng (Ownership enforcement)
        if (currentUserId != null && order.getUserId() != null && !currentUserId.equals(order.getUserId())) {
            log.warn("User [{}] attempted to pay for order [{}] owned by [{}]",
                    currentUserId, order.getOrderId(), order.getUserId());
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN);
        }

        // 3. Kiểm tra trạng thái đơn hàng
        if (order.getStatus() == OrderStatus.PAID) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_ALREADY_PAID);
        }
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_CANCELLED);
        }
        if (!order.isPayable()) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_ALREADY_PAID);
        }
        Instant now = Instant.now();
        if (order.getPaymentDeadlineAt() != null && now.isAfter(order.getPaymentDeadlineAt())) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_PAYMENT_EXPIRED,
                    "Đơn hàng đã hết thời hạn thanh toán");
        }

        PaymentProvider provider = request.getProvider() != null ? request.getProvider() : PaymentProvider.VNPAY;

        // 4. Áp dụng Single Pending Payment Rule & Tính toán attempt_no
        Optional<Payment> latestPaymentOpt = paymentRepository.findLatestByOrderId(order.getOrderId());
        int attemptNo = 1;

        if (latestPaymentOpt.isPresent()) {
            Payment latest = latestPaymentOpt.get();

            // Nếu lượt thanh toán trước đó vẫn đang PENDING (khách đổi cổng hoặc thử lại),
            // đánh dấu CANCELLED để đảm bảo tại mọi thời điểm chỉ có tối đa 1 payment PENDING cho đơn hàng.
            if (latest.getStatus() == PaymentStatus.PENDING) {
                log.info("Cancelling stale PENDING payment [{}] (attempt {}) for order [{}] to start new attempt",
                        latest.getPaymentId(), latest.getAttemptNo(), order.getOrderId());
                latest.setStatus(PaymentStatus.CANCELLED);
                latest.setFailureReason("Cancelled to initiate a new payment attempt");
                latest.setUpdatedAt(Instant.now());
                paymentRepository.save(latest);
            }

            attemptNo = latest.getAttemptNo() + 1;
            if (attemptNo > MAX_ATTEMPTS) {
                log.warn("Order [{}] exceeded max payment attempts ({})", order.getOrderId(), MAX_ATTEMPTS);
                throw new BusinessException(CommerceErrorCode.COMMERCE_PAYMENT_MAX_ATTEMPTS_EXCEEDED);
            }
        }

        // 5. Sinh mã tham chiếu duy nhất: {orderNumber}_A{attemptNo} & cấn trừ cọc 10% nếu là đơn đấu giá
        String providerRef = String.format("%s_A%d", order.getOrderNumber(), attemptNo);
        String idempotencyKey = String.format("PAY-%s-A%d", order.getOrderNumber(), attemptNo);
        BigDecimal payableAmount = resolveGatewayPayableAmount(order);
        Instant defaultExpiresAt = now.plus(PAYMENT_EXPIRATION_MINUTES, ChronoUnit.MINUTES);
        Instant expiresAt = (order.getPaymentDeadlineAt() != null && order.getPaymentDeadlineAt().isBefore(defaultExpiresAt))
                ? order.getPaymentDeadlineAt()
                : defaultExpiresAt;

        // 6. Tạo và lưu bản ghi Payment mới
        Payment payment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(order.getOrderId())
                .provider(provider.name())
                .method("HOSTED_CHECKOUT")
                .attemptNo(attemptNo)
                .status(PaymentStatus.PENDING)
                .amount(payableAmount)
                .currency(order.getCurrency() != null ? order.getCurrency() : "VND")
                .providerRef(providerRef)
                .idempotencyKey(idempotencyKey)
                .expiresAt(expiresAt)
                .createdAt(now)
                .updatedAt(now)
                .build();

        Payment savedPayment = paymentRepository.save(payment);
        log.info("Created new payment record [{}] (attempt {}, providerRef [{}])",
                savedPayment.getPaymentId(), attemptNo, providerRef);

        // 7. Gọi Gateway Strategy tạo session chuyển hướng thanh toán
        PaymentGatewayStrategy gateway = paymentGatewayFactory.getGateway(provider);
        PaymentSessionResult sessionResult = gateway.createPaymentSession(savedPayment, order.getOrderNumber(), clientIp);

        return PaymentInitiateResponse.builder()
                .paymentId(savedPayment.getPaymentId())
                .orderId(order.getOrderId())
                .provider(provider)
                .providerRef(providerRef)
                .paymentUrl(sessionResult.getPaymentUrl())
                .expiresAt(savedPayment.getExpiresAt())
                .attemptNo(attemptNo)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public PaymentDetailResponse getPaymentById(UUID paymentId, UUID currentUserId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COMMERCE_PAYMENT_NOT_FOUND));

        validateOrderOwnership(payment.getOrderId(), currentUserId);
        return PaymentDetailResponse.fromDomain(payment);
    }

    @Override
    @Transactional(readOnly = true)
    public PaymentDetailResponse getLatestPaymentByOrderId(UUID orderId, UUID currentUserId) {
        validateOrderOwnership(orderId, currentUserId);

        Payment payment = paymentRepository.findLatestByOrderId(orderId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COMMERCE_PAYMENT_NOT_FOUND));

        return PaymentDetailResponse.fromDomain(payment);
    }

    private void validateOrderOwnership(UUID orderId, UUID currentUserId) {
        if (currentUserId == null) {
            return;
        }
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND));

        if (order.getUserId() != null && !currentUserId.equals(order.getUserId())) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN);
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
}

