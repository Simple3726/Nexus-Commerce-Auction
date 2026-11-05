package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.ShippingQuoteResult;
import com.nexus.commerce.application.dto.request.CreateOrderRequest;
import com.nexus.commerce.application.dto.response.OrderItemResponse;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.application.port.out.CheckoutRepositoryPort;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.*;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class OrderApplicationService {

    private final OrderRepository orderRepository;
    private final CheckoutRepositoryPort checkoutRepositoryPort;
    private final CartRepositoryPort cartRepositoryPort;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;
    private final FulfillmentClientPort fulfillmentClientPort;
    private final PaymentApplicationService paymentApplicationService;
    private final CheckoutExpirationHelper checkoutExpirationHelper;
    private final TransactionTemplate transactionTemplate;

    public OrderResponse placeOrder(UUID buyerId, CreateOrderRequest request) {
        return placeOrder(buyerId, request, "127.0.0.1");
    }

    public OrderResponse placeOrder(UUID buyerId, CreateOrderRequest request, String clientIp) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }
        if (request == null || request.checkoutId() == null) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout ID is required");
        }

        // 1. Resolve Idempotency Key & Payment Method
        String idempotencyKey = (request.idempotencyKey() != null && !request.idempotencyKey().isBlank())
                ? request.idempotencyKey().trim()
                : UUID.randomUUID().toString();

        String paymentMethod = (request.paymentMethod() != null && !request.paymentMethod().isBlank())
                ? request.paymentMethod().trim().toUpperCase()
                : "COD";

        if (!"COD".equals(paymentMethod) && !"VNPAY".equals(paymentMethod) && !"QR_PAY".equals(paymentMethod)) {
            throw new BusinessException(CommerceErrorCode.INVALID_PAYMENT_METHOD,
                    "Unsupported payment method: " + request.paymentMethod());
        }

        // 2. Check if Order with idempotencyKey already exists (Replay)
        Optional<Order> existingByIdemp = orderRepository.findByIdempotencyKey(idempotencyKey);
        if (existingByIdemp.isPresent()) {
            Order existing = existingByIdemp.get();
            if (!buyerId.equals(existing.getUserId())) {
                throw new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT,
                        "Idempotency key has already been used by another session");
            }
            if (request.checkoutId() != null && !request.checkoutId().equals(existing.getCheckoutId())) {
                throw new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT,
                        "Idempotency key was previously used with a different checkout session");
            }
            String paymentUrl = resolvePaymentUrlForExistingOrder(existing, clientIp, paymentMethod);
            log.info("Returning existing order {} for idempotency key {}", existing.getOrderId(), idempotencyKey);
            return toResponse(existing, paymentUrl);
        }

        // 3. Check if Order for checkoutId already exists before locking (Replay)
        Optional<Order> existingByCheckout = orderRepository.findByCheckoutId(request.checkoutId());
        if (existingByCheckout.isPresent()) {
            Order existing = existingByCheckout.get();
            if (!buyerId.equals(existing.getUserId())) {
                throw new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT,
                        "Checkout session has already been used by another order");
            }
            String paymentUrl = resolvePaymentUrlForExistingOrder(existing, clientIp, paymentMethod);
            log.info("Returning existing order {} for checkout {}", existing.getOrderId(), request.checkoutId());
            return toResponse(existing, paymentUrl);
        }

        // 4. Pre-lock Expiration Check (Safe from Deadlock - commits in dedicated transaction)
        Optional<Checkout> preCheckOpt = checkoutRepositoryPort.findById(request.checkoutId());
        if (preCheckOpt.isPresent()) {
            Checkout preCheck = preCheckOpt.get();
            if (preCheck.isOpen() && preCheck.isExpired()) {
                log.warn("Checkout {} is already expired before lock. Marking EXPIRED in separate transaction.", preCheck.getCheckoutId());
                checkoutExpirationHelper.markExpiredInSeparateTransaction(preCheck.getCheckoutId());
                throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session has expired");
            }
        }

        // 5. Pre-validation of Checkout (read-only, OUTSIDE DB lock)
        Checkout checkoutSnapshot = checkoutRepositoryPort.findById(request.checkoutId())
                .or(() -> checkoutRepositoryPort.findByIdWithLock(request.checkoutId()))
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session not found"));

        if (!buyerId.equals(checkoutSnapshot.getUserId())) {
            log.warn("Checkout {} does not belong to buyer {}", request.checkoutId(), buyerId);
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session does not belong to buyer");
        }

        if (checkoutSnapshot.getStatus() == CheckoutStatus.COMPLETED) {
            log.warn("Checkout {} has already been completed", checkoutSnapshot.getCheckoutId());
            throw new BusinessException(CommerceErrorCode.CHECKOUT_ALREADY_COMPLETED, "Checkout session has already been completed");
        }

        if (checkoutSnapshot.isOpen() && checkoutSnapshot.isExpired()) {
            log.warn("Checkout {} has expired. Marking EXPIRED.", checkoutSnapshot.getCheckoutId());
            checkoutSnapshot.markExpired();
            checkoutRepositoryPort.save(checkoutSnapshot);
            if (checkoutExpirationHelper != null) {
                checkoutExpirationHelper.markExpiredInSeparateTransaction(checkoutSnapshot.getCheckoutId());
            }
            throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session has expired");
        }

        if (checkoutSnapshot.getStatus() != CheckoutStatus.CONFIRMED) {
            log.warn("Checkout {} is not confirmed (status: {})", checkoutSnapshot.getCheckoutId(), checkoutSnapshot.getStatus());
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Checkout session has not been confirmed");
        }

        if (checkoutSnapshot.getItems() == null || checkoutSnapshot.getItems().isEmpty()) {
            log.warn("Checkout {} has no items", checkoutSnapshot.getCheckoutId());
            throw new BusinessException(CommerceErrorCode.CART_EMPTY, "Cannot place order with an empty checkout session");
        }

        // 6. Validate Confirmed Shipping Snapshot (TD-12: Fixed Shipping Price after confirmation)
        String shippingAddress = (checkoutSnapshot.getShippingAddress() != null && !checkoutSnapshot.getShippingAddress().isBlank())
                ? checkoutSnapshot.getShippingAddress()
                : request.shippingAddress();

        if (shippingAddress == null || shippingAddress.isBlank()) {
            log.warn("Checkout {} missing shipping address", checkoutSnapshot.getCheckoutId());
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Shipping address is missing");
        }

        if (checkoutSnapshot.getShippingFee() == null) {
            log.warn("Checkout {} missing confirmed shipping fee", checkoutSnapshot.getCheckoutId());
            throw new BusinessException(CommerceErrorCode.SHIPPING_FEE_NOT_CONFIRMED, "Shipping fee has not been confirmed");
        }

        // 7. Synchronous Inventory Reservation with Fulfillment (OUTSIDE DB Lock)
        String reservationIdempotencyKey = idempotencyKey;
        InventoryReservationResult reservation = fulfillmentClientPort.reserveInventory(
                checkoutSnapshot.getCheckoutId(), null, checkoutSnapshot.getItems(), reservationIdempotencyKey
        );
        if (reservation == null || !reservation.isActive()) {
            log.warn("Inventory reservation failed for checkout {}", checkoutSnapshot.getCheckoutId());
            throw new BusinessException(CommerceErrorCode.INSUFFICIENT_STOCK,
                    "One or more items in the order are out of stock");
        }

        // 8. Order DB Transaction (DEDICATED ISOLATED TRANSACTION via TransactionTemplate)
        Order savedOrder;
        try {
            savedOrder = transactionTemplate.execute(status -> {
                Checkout checkout = checkoutRepositoryPort.findByIdWithLock(request.checkoutId())
                        .orElseThrow(() -> new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session not found"));

                if (checkout.getStatus() == CheckoutStatus.COMPLETED) {
                    Optional<Order> completedOrder = orderRepository.findByCheckoutId(checkout.getCheckoutId());
                    if (completedOrder.isPresent()) {
                        log.info("Checkout {} is already COMPLETED with order {}. Returning existing order.",
                                checkout.getCheckoutId(), completedOrder.get().getOrderId());
                        return completedOrder.get();
                    }
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_ALREADY_COMPLETED, "Checkout session has already been completed");
                }
                if (checkout.isOpen() && checkout.isExpired()) {
                    checkout.markExpired();
                    checkoutRepositoryPort.save(checkout);
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session has expired");
                }
                if (checkout.getStatus() != CheckoutStatus.CONFIRMED) {
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Checkout session has not been confirmed");
                }

                Optional<Order> afterLockExisting = orderRepository.findByCheckoutId(request.checkoutId());
                if (afterLockExisting.isPresent()) {
                    log.info("Order {} was already placed for checkout {}", afterLockExisting.get().getOrderId(), request.checkoutId());
                    return afterLockExisting.get();
                }
                if (checkout.isOpen() && checkout.isExpired()) {
                    checkout.markExpired();
                    checkoutRepositoryPort.save(checkout);
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session has expired");
                }
                if (checkout.getStatus() != CheckoutStatus.CONFIRMED) {
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Checkout session has not been confirmed");
                }

                UUID orderId = UUID.randomUUID();
                String orderNumber = generateOrderNumber();
                Instant now = Instant.now();

                BigDecimal subtotal = checkout.getSubtotal() != null ? checkout.getSubtotal() : BigDecimal.ZERO;
                BigDecimal taxAmount = checkout.getTaxAmount() != null ? checkout.getTaxAmount() : BigDecimal.ZERO;
                BigDecimal discountAmount = checkout.getDiscountAmount() != null ? checkout.getDiscountAmount() : BigDecimal.ZERO;
                BigDecimal shippingFee = checkout.getShippingFee() != null ? checkout.getShippingFee() : BigDecimal.ZERO;
                BigDecimal totalAmount = subtotal.add(taxAmount).add(shippingFee).subtract(discountAmount);
                if (totalAmount.compareTo(BigDecimal.ZERO) < 0) {
                    totalAmount = BigDecimal.ZERO;
                }

                Order order = Order.builder()
                        .orderId(orderId)
                        .orderNumber(orderNumber)
                        .idempotencyKey(idempotencyKey)
                        .source("CART")
                        .checkoutId(checkout.getCheckoutId())
                        .userId(buyerId)
                        .status(OrderStatus.PENDING_PAYMENT)
                        .currency(checkout.getCurrency() != null ? checkout.getCurrency() : "VND")
                        .subtotal(subtotal)
                        .taxAmount(taxAmount)
                        .discountAmount(discountAmount)
                        .shippingFee(shippingFee)
                        .carrierCost(checkout.getCarrierCost())
                        .totalAmount(totalAmount)
                        .shippingAddress(shippingAddress)
                        .shippingQuoteId(checkout.getShippingQuoteId())
                        .carrierCode(checkout.getCarrierCode())
                        .carrierServiceCode(checkout.getCarrierServiceCode())
                        .estimatedDeliveryAt(checkout.getEstimatedDeliveryAt())
                        .version(0)
                        .createdAt(now)
                        .updatedAt(now)
                        .items(new ArrayList<>())
                        .build();

                for (CheckoutItem ci : checkout.getItems()) {
                    OrderItem oi = OrderItem.create(
                            orderId,
                            ci.getProductId(),
                            ci.getSkuId(),
                            ci.getSellerId(),
                            ci.getProductName(),
                            ci.getSkuCode(),
                            ci.getVariantName(),
                            null,
                            ci.getQuantity(),
                            ci.getUnitPrice(),
                            BigDecimal.ZERO
                    );
                    order.addItem(oi);
                }

                Order saved = orderRepository.save(order);

                OrderStatusHistory history = OrderStatusHistory.builder()
                        .historyId(UUID.randomUUID())
                        .orderId(orderId)
                        .oldStatus(null)
                        .newStatus(OrderStatus.PENDING_PAYMENT.name())
                        .changedBy(buyerId)
                        .changedAt(now)
                        .note("Order created from checkout " + checkout.getCheckoutId())
                        .build();
                orderStatusHistoryRepository.save(history);

                checkout.setInventoryReservationRef(reservation.reservationId().toString());
                checkout.markCompleted();
                checkoutRepositoryPort.save(checkout);

                if (checkout.getCartId() != null) {
                    cartRepositoryPort.findById(checkout.getCartId()).ifPresent(cart -> {
                        cart.markConverted();
                        cartRepositoryPort.save(cart);
                        log.info("Marked cart {} as CONVERTED for order {}", cart.getCartId(), saved.getOrderId());
                    });
                }

                return saved;
            });
        } catch (DataIntegrityViolationException ex) {
            log.warn("Data integrity violation during order placement for checkout {}: {}",
                    request.checkoutId(), ex.getMessage());
            // Compensation: only release if Order was not committed by any thread for this checkout using this reservation
            Optional<Order> checkOrder = orderRepository.findByCheckoutId(request.checkoutId());
            boolean orderCommittedWithThisReservation = false;
            if (checkOrder.isPresent()) {
                Optional<Checkout> currentCheckout = checkoutRepositoryPort.findById(request.checkoutId());
                if (currentCheckout.isPresent() && reservation.reservationId().toString().equals(currentCheckout.get().getInventoryReservationRef())) {
                    orderCommittedWithThisReservation = true;
                }
            }
            if (!orderCommittedWithThisReservation) {
                fulfillmentClientPort.releaseReservation(reservation.reservationId(), reservationIdempotencyKey);
            }
            if (ex.getMessage() != null && ex.getMessage().contains("uq_orders_idempotency")) {
                throw new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT,
                        "Idempotency key has already been used by another session");
            }
            if (ex.getMessage() != null && ex.getMessage().contains("ux_orders_checkout")) {
                throw new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT,
                        "An order has already been created for this checkout session");
            }
            throw ex;
        } catch (Exception ex) {
            Optional<Order> checkOrder = orderRepository.findByCheckoutId(request.checkoutId());
            boolean orderCommittedWithThisReservation = false;
            if (checkOrder.isPresent()) {
                Optional<Checkout> currentCheckout = checkoutRepositoryPort.findById(request.checkoutId());
                if (currentCheckout.isPresent() && reservation.reservationId().toString().equals(currentCheckout.get().getInventoryReservationRef())) {
                    orderCommittedWithThisReservation = true;
                }
            }
            if (!orderCommittedWithThisReservation) {
                fulfillmentClientPort.releaseReservation(reservation.reservationId(), reservationIdempotencyKey);
            }
            throw ex;
        }

        // If a concurrent thread won and placed order with different idempotency key,
        // release our reservation ONLY IF it is not the winning reservation committed to the checkout/order.
        if (savedOrder.getCheckoutId() != null
                && savedOrder.getCheckoutId().equals(checkoutSnapshot.getCheckoutId())
                && !idempotencyKey.equals(savedOrder.getIdempotencyKey())) {
            Optional<Checkout> currentCheckout = checkoutRepositoryPort.findById(checkoutSnapshot.getCheckoutId());
            boolean isCommittedReservation = currentCheckout.isPresent()
                    && reservation.reservationId().toString().equals(currentCheckout.get().getInventoryReservationRef());
            if (!isCommittedReservation) {
                fulfillmentClientPort.releaseReservation(reservation.reservationId(), reservationIdempotencyKey);
            } else {
                log.info("Concurrent request with idempotency key {} received shared reservationId {}. Skipping release as it is committed to order {}.",
                        idempotencyKey, reservation.reservationId(), savedOrder.getOrderId());
            }
        }

        // 9. Post-Commit Payment Initiation (OUTSIDE DB Transaction & Lock)
        String paymentUrl = null;
        if ("VNPAY".equals(paymentMethod) || "QR_PAY".equals(paymentMethod)) {
            try {
                PaymentSessionResult paymentSession = paymentApplicationService.initiatePayment(
                        savedOrder, clientIp, paymentMethod
                );
                paymentUrl = paymentSession.getPaymentUrl();
            } catch (Exception ex) {
                log.error("Failed to initialize payment session for order {}: {}", savedOrder.getOrderId(), ex.getMessage());
                // Order is successfully committed at PENDING_PAYMENT, buyer can retry payment
            }
        }

        return toResponse(savedOrder, paymentUrl);
    }

    private String resolvePaymentUrlForExistingOrder(Order existing, String clientIp, String paymentMethod) {
        if (!existing.isPayable()) {
            return null;
        }
        if ("VNPAY".equals(paymentMethod) || "QR_PAY".equals(paymentMethod)) {
            try {
                PaymentSessionResult session = paymentApplicationService.initiatePayment(existing, clientIp, paymentMethod);
                return session.getPaymentUrl();
            } catch (Exception ex) {
                log.warn("Could not retrieve active payment session for existing order {}: {}", existing.getOrderId(), ex.getMessage());
            }
        }
        return null;
    }

    private String generateOrderNumber() {
        String dateStr = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String randSuffix = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        return "ORD-" + dateStr + "-" + randSuffix;
    }

    private OrderResponse toResponse(Order order, String paymentUrl) {
        List<OrderItemResponse> itemResponses = order.getItems() != null
                ? order.getItems().stream()
                .map(item -> new OrderItemResponse(
                        item.getOrderItemId(),
                        item.getProductId(),
                        item.getSkuId(),
                        item.getSellerId(),
                        item.getProductName(),
                        item.getSkuCode(),
                        item.getVariantName(),
                        item.getProductImageUrl(),
                        item.getQuantity(),
                        item.getUnitPrice(),
                        item.getDiscountAmount(),
                        item.getSubtotal()
                ))
                .toList()
                : List.of();

        return new OrderResponse(
                order.getOrderId(),
                order.getOrderNumber(),
                order.getCheckoutId(),
                order.getUserId(),
                order.getSource(),
                order.getStatus(),
                order.getCurrency(),
                order.getSubtotal(),
                order.getTaxAmount(),
                order.getDiscountAmount(),
                order.getShippingFee(),
                order.getTotalAmount(),
                order.getShippingAddress(),
                itemResponses,
                order.getPaymentDeadlineAt(),
                order.getPaidAt(),
                order.getCancelledAt(),
                order.getCancelReason(),
                order.getCreatedAt(),
                order.getUpdatedAt(),
                paymentUrl
        );
    }
}
