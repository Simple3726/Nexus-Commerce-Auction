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

        // 4. Pre-Lock Checkout Validation (Fail Fast)
        checkoutExpirationHelper.expireCheckoutIfOverdue(request.checkoutId());
        Checkout checkoutSnapshot = checkoutRepositoryPort.findById(request.checkoutId())
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session not found"));

        if (!buyerId.equals(checkoutSnapshot.getUserId())) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session does not belong to buyer");
        }
        if (checkoutSnapshot.getStatus() == CheckoutStatus.COMPLETED) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_ALREADY_COMPLETED, "Checkout session has already been completed");
        }
        if (checkoutSnapshot.isExpired()) {
            checkoutRepositoryPort.expireCheckoutSession(request.checkoutId());
            throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session has expired");
        }
        if (checkoutSnapshot.getStatus() != CheckoutStatus.CONFIRMED) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Checkout session has not been confirmed");
        }
        if (checkoutSnapshot.getItems() == null || checkoutSnapshot.getItems().isEmpty()) {
            throw new BusinessException(CommerceErrorCode.CART_EMPTY, "Cannot place order with an empty checkout session");
        }

        // 5. Resolve Shipping Address & Shipping Fee
        String finalShippingAddress = (request.shippingAddress() != null && !request.shippingAddress().isBlank())
                ? request.shippingAddress().trim()
                : checkoutSnapshot.getShippingAddress();

        if (finalShippingAddress == null || finalShippingAddress.isBlank()) {
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Shipping address is missing");
        }

        BigDecimal finalShippingFee = checkoutSnapshot.getShippingFee();
        if (finalShippingFee == null || finalShippingFee.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessException(CommerceErrorCode.SHIPPING_FEE_NOT_CONFIRMED, "Shipping fee has not been confirmed");
        }

        // 6. Synchronous Inventory Reservation with Fulfillment (OUTSIDE DB Lock)
        InventoryReservationResult reservation = fulfillmentClientPort.reserveInventory(
                checkoutSnapshot.getCheckoutId(),
                checkoutSnapshot.getItems(),
                idempotencyKey
        );
        if (!reservation.isSuccess()) {
            throw new BusinessException(CommerceErrorCode.INSUFFICIENT_STOCK,
                    "Failed to reserve inventory: " + reservation.getErrorMessage());
        }

        // 7. Atomic DB Transaction with Pessimistic Lock on Checkout
        Order savedOrder;
        String reservationIdempotencyKey = "REL-" + idempotencyKey;
        try {
            savedOrder = transactionTemplate.execute(status -> {
                Checkout checkout = checkoutRepositoryPort.findByIdForUpdate(request.checkoutId())
                        .orElseThrow(() -> new BusinessException(CommerceErrorCode.CHECKOUT_NOT_FOUND, "Checkout session not found"));

                if (checkout.getStatus() == CheckoutStatus.COMPLETED) {
                    Optional<Order> alreadyCreated = orderRepository.findByCheckoutId(request.checkoutId());
                    if (alreadyCreated.isPresent()) {
                        return alreadyCreated.get();
                    }
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_ALREADY_COMPLETED, "Checkout session has already been completed");
                }

                if (checkout.isExpired()) {
                    checkout.setStatus(CheckoutStatus.EXPIRED);
                    checkoutRepositoryPort.save(checkout);
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session has expired");
                }
                if (checkout.getStatus() != CheckoutStatus.CONFIRMED) {
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Checkout session has not been confirmed");
                }

                // Check again for expiration against current time under lock
                if (checkout.getExpiresAt() != null && Instant.now().isAfter(checkout.getExpiresAt())) {
                    checkout.setStatus(CheckoutStatus.EXPIRED);
                    checkoutRepositoryPort.save(checkout);
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED, "Checkout session has expired");
                }

                // Double check idempotency under transaction
                Optional<Order> idempCheck = orderRepository.findByIdempotencyKey(idempotencyKey);
                if (idempCheck.isPresent()) {
                    return idempCheck.get();
                }

                // Verify quotes from Fulfillment v1.4 if present
                BigDecimal carrierCost = BigDecimal.ZERO;
                if (checkout.getShippingQuoteId() != null && !checkout.getShippingQuoteId().isBlank()) {
                    Optional<ShippingQuoteResult> quoteOpt = fulfillmentClientPort.getQuote(checkout.getShippingQuoteId());
                    if (quoteOpt.isPresent()) {
                        ShippingQuoteResult quote = quoteOpt.get();
                        if (quote.isExpired()) {
                            throw new BusinessException(CommerceErrorCode.SHIPPING_QUOTE_EXPIRED,
                                    "Shipping quote has expired. Please refresh shipping options.");
                        }
                        carrierCost = quote.carrierCost() != null ? quote.carrierCost() : BigDecimal.ZERO;
                    }
                }

                // Build Order Entity
                UUID orderId = UUID.randomUUID();
                String orderNumber = generateOrderNumber();

                Order order = Order.builder()
                        .orderId(orderId)
                        .orderNumber(orderNumber)
                        .idempotencyKey(idempotencyKey)
                        .source("CART")
                        .checkoutId(checkout.getCheckoutId())
                        .userId(buyerId)
                        .status(OrderStatus.PENDING_PAYMENT)
                        .currency(checkout.getCurrency() != null ? checkout.getCurrency() : "VND")
                        .subtotal(checkout.getSubtotal())
                        .taxAmount(checkout.getTaxAmount())
                        .discountAmount(checkout.getDiscountAmount())
                        .shippingFee(finalShippingFee)
                        .carrierCost(carrierCost)
                        .totalAmount(checkout.getTotalAmount())
                        .shippingAddress(finalShippingAddress)
                        .shippingQuoteId(checkout.getShippingQuoteId())
                        .carrierCode(checkout.getCarrierCode())
                        .carrierServiceCode(checkout.getCarrierServiceCode())
                        .estimatedDeliveryAt(checkout.getEstimatedDeliveryAt())
                        .createdAt(Instant.now())
                        .updatedAt(Instant.now())
                        .build();

                // Build Order Items
                for (CheckoutItem ci : checkout.getItems()) {
                    OrderItem item = OrderItem.builder()
                            .orderItemId(UUID.randomUUID())
                            .orderId(orderId)
                            .productId(ci.getProductId())
                            .skuId(ci.getSkuId())
                            .sellerId(ci.getSellerId())
                            .productName(ci.getProductName())
                            .skuCode(ci.getSkuCode())
                            .variantName(ci.getVariantName())
                            .quantity(ci.getQuantity())
                            .unitPrice(ci.getUnitPrice())
                            .discountAmount(BigDecimal.ZERO)
                            .subtotal(ci.getSubtotal())
                            .createdAt(Instant.now())
                            .updatedAt(Instant.now())
                            .build();
                    order.addItem(item);
                }

                // Save Order
                Order createdOrder = orderRepository.save(order);

                // Record initial Order Status History (Audit)
                OrderStatusHistory history = OrderStatusHistory.builder()
                        .historyId(UUID.randomUUID())
                        .orderId(orderId)
                        .oldStatus(null)
                        .newStatus(OrderStatus.PENDING_PAYMENT.name())
                        .changedBy(buyerId)
                        .changedAt(Instant.now())
                        .note("Order placed via " + paymentMethod)
                        .build();
                orderStatusHistoryRepository.save(history);

                // Transition Checkout status to COMPLETED
                checkout.setStatus(CheckoutStatus.COMPLETED);
                checkout.setUpdatedAt(Instant.now());
                checkoutRepositoryPort.save(checkout);

                // Soft-clear active cart items
                try {
                    Optional<Cart> cartOpt = cartRepositoryPort.findActiveByUserId(buyerId);
                    if (cartOpt.isPresent()) {
                        Cart cart = cartOpt.get();
                        cart.getItems().clear();
                        cart.setSubtotal(BigDecimal.ZERO);
                        cart.setUpdatedAt(Instant.now());
                        cartRepositoryPort.save(cart);
                    }
                } catch (Exception ex) {
                    log.warn("Failed to clear cart for buyer {} after order placement: {}", buyerId, ex.getMessage());
                }

                log.info("Successfully placed order {} (orderNumber={}) for buyer {} from checkout {}",
                        orderId, orderNumber, buyerId, checkout.getCheckoutId());

                return createdOrder;
            });
        } catch (DataIntegrityViolationException ex) {
            // Rollback inventory reservation on unique constraint or concurrency collision
            fulfillmentClientPort.releaseReservation(reservation.reservationId(), reservationIdempotencyKey);
            log.warn("Concurrent duplicate order placement for idempotencyKey {} or checkoutId {}: {}",
                    idempotencyKey, request.checkoutId(), ex.getMessage());
            Optional<Order> collisionOrder = orderRepository.findByIdempotencyKey(idempotencyKey);
            if (collisionOrder.isPresent()) {
                return toResponse(collisionOrder.get(), resolvePaymentUrlForExistingOrder(collisionOrder.get(), clientIp, paymentMethod));
            }
            Optional<Order> checkoutCollision = orderRepository.findByCheckoutId(request.checkoutId());
            if (checkoutCollision.isPresent()) {
                return toResponse(checkoutCollision.get(), resolvePaymentUrlForExistingOrder(checkoutCollision.get(), clientIp, paymentMethod));
            }
            throw new BusinessException(CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT,
                    "Order placement conflict, please check existing orders");
        } catch (BusinessException be) {
            if (be.getErrorCode() == CommerceErrorCode.ORDER_IDEMPOTENCY_CONFLICT) {
                Optional<Order> idempOrder = orderRepository.findByIdempotencyKey(idempotencyKey);
                if (idempOrder.isPresent()) {
                    return toResponse(idempOrder.get(), resolvePaymentUrlForExistingOrder(idempOrder.get(), clientIp, paymentMethod));
                }
                Optional<Order> chkOrder = orderRepository.findByCheckoutId(request.checkoutId());
                if (chkOrder.isPresent()) {
                    return toResponse(chkOrder.get(), resolvePaymentUrlForExistingOrder(chkOrder.get(), clientIp, paymentMethod));
                }
            }
            fulfillmentClientPort.releaseReservation(reservation.reservationId(), reservationIdempotencyKey);
            throw be;
        } catch (Exception ex) {
            fulfillmentClientPort.releaseReservation(reservation.reservationId(), reservationIdempotencyKey);
            log.error("Unexpected error placing order for checkout {}: {}", request.checkoutId(), ex.getMessage(), ex);
            throw new BusinessException(CommerceErrorCode.INTERNAL_ERROR, "Unexpected error placing order: " + ex.getMessage());
        }

        // 8. Post-Commit Payment Initiation (OUTSIDE DB Transaction & Lock)
        String paymentUrl = null;
        if ("VNPAY".equals(paymentMethod) || "QR_PAY".equals(paymentMethod)) {
            try {
                PaymentSessionResult paymentSession = paymentApplicationService.initiatePayment(
                        savedOrder, clientIp, paymentMethod
                );
                paymentUrl = paymentSession.getPaymentUrl();
            } catch (Exception ex) {
                log.error("Failed to initialize payment session for order {}: {}", savedOrder.getOrderId(), ex.getMessage());
            }
        }

        return toResponse(savedOrder, paymentUrl);
    }

    // =========================================================================
    // Query & Status Management APIs (Buyer, Seller & Admin)
    // =========================================================================

    @Transactional(readOnly = true)
    public List<OrderResponse> getBuyerOrders(UUID buyerId, String statusStr, int page, int limit) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }
        OrderStatus status = parseStatus(statusStr);
        List<Order> orders = status != null
                ? orderRepository.findByUserIdAndStatus(buyerId, status)
                : orderRepository.findByUserId(buyerId);

        return paginate(orders, page, limit).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrderDetail(UUID requestingUserId, String role, String orderIdentifier) {
        Order order = findOrderByIdentifier(orderIdentifier);
        boolean isAdmin = "ADMIN".equalsIgnoreCase(role);
        boolean isOwner = requestingUserId != null && requestingUserId.equals(order.getUserId());
        boolean isSellerOfOrder = requestingUserId != null && order.getItems() != null &&
                order.getItems().stream().anyMatch(i -> requestingUserId.equals(i.getSellerId()));

        if (!isAdmin && !isOwner && !isSellerOfOrder) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to view order " + orderIdentifier);
        }

        return toResponse(order);
    }

    @Transactional
    public OrderResponse cancelOrder(UUID requestingUserId, String role, String orderIdentifier, String reason) {
        Order order = findOrderByIdentifier(orderIdentifier);
        boolean isAdmin = "ADMIN".equalsIgnoreCase(role);
        boolean isOwner = requestingUserId != null && requestingUserId.equals(order.getUserId());
        boolean isSellerOfOrder = requestingUserId != null && order.getItems() != null &&
                order.getItems().stream().anyMatch(i -> requestingUserId.equals(i.getSellerId()));

        if (!isAdmin && !isOwner && !isSellerOfOrder) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to cancel order " + orderIdentifier);
        }

        if (order.getStatus() == OrderStatus.CANCELLED) {
            return toResponse(order);
        }

        if (order.getStatus() == OrderStatus.DELIVERED || order.getStatus() == OrderStatus.SHIPPED) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_CANCELLED,
                    "Cannot cancel order already in status " + order.getStatus());
        }

        if (isOwner && !isAdmin && !isSellerOfOrder && order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_CANCELLED,
                    "Buyer can only cancel orders in PENDING_PAYMENT status");
        }

        OrderStatus oldStatus = order.getStatus();
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledAt(Instant.now());
        order.setCancelReason(reason != null && !reason.isBlank() ? reason.trim() : "Cancelled by user");
        order.setUpdatedAt(Instant.now());
        Order saved = orderRepository.save(order);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(saved.getOrderId())
                .oldStatus(oldStatus != null ? oldStatus.name() : null)
                .newStatus(OrderStatus.CANCELLED.name())
                .changedBy(requestingUserId)
                .changedAt(Instant.now())
                .note(reason != null ? reason.trim() : "Order cancelled")
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Order {} cancelled by user {} (role: {}): {}", saved.getOrderId(), requestingUserId, role, reason);
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getSellerOrders(UUID sellerId, String statusStr, int page, int limit) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Seller ID is required");
        }
        OrderStatus status = parseStatus(statusStr);
        List<Order> orders = status != null
                ? orderRepository.findBySellerIdAndStatus(sellerId, status)
                : orderRepository.findBySellerId(sellerId);

        return paginate(orders, page, limit).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public OrderResponse updateSellerOrderStatus(UUID sellerId, String orderIdentifier, String statusStr, String note) {
        Order order = findOrderByIdentifier(orderIdentifier);
        boolean isSellerOfOrder = sellerId != null && order.getItems() != null &&
                order.getItems().stream().anyMatch(i -> sellerId.equals(i.getSellerId()));

        if (!isSellerOfOrder) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to update status of order " + orderIdentifier);
        }

        OrderStatus newStatus = parseStatus(statusStr);
        if (newStatus == null) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Valid new status is required");
        }

        OrderStatus oldStatus = order.getStatus();
        order.setStatus(newStatus);
        order.setUpdatedAt(Instant.now());
        if (newStatus == OrderStatus.DELIVERED) {
            order.setCompletedAt(Instant.now());
        }
        Order saved = orderRepository.save(order);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(saved.getOrderId())
                .oldStatus(oldStatus != null ? oldStatus.name() : null)
                .newStatus(newStatus.name())
                .changedBy(sellerId)
                .changedAt(Instant.now())
                .note(note)
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Order {} status updated to {} by seller {}: {}", saved.getOrderId(), newStatus, sellerId, note);
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getAdminOrders(String statusStr, int page, int limit) {
        OrderStatus status = parseStatus(statusStr);
        List<Order> orders = status != null
                ? orderRepository.findAllOrdersByStatus(status)
                : orderRepository.findAllOrders();

        return paginate(orders, page, limit).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public OrderResponse updateAdminOrderStatus(UUID adminId, String orderIdentifier, String statusStr, String note) {
        Order order = findOrderByIdentifier(orderIdentifier);
        OrderStatus newStatus = parseStatus(statusStr);
        if (newStatus == null) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Valid new status is required");
        }

        OrderStatus oldStatus = order.getStatus();
        order.setStatus(newStatus);
        order.setUpdatedAt(Instant.now());
        if (newStatus == OrderStatus.DELIVERED) {
            order.setCompletedAt(Instant.now());
        }
        if (newStatus == OrderStatus.CANCELLED) {
            order.setCancelledAt(Instant.now());
            order.setCancelReason(note != null ? note : "Cancelled by admin");
        }
        Order saved = orderRepository.save(order);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(saved.getOrderId())
                .oldStatus(oldStatus != null ? oldStatus.name() : null)
                .newStatus(newStatus.name())
                .changedBy(adminId)
                .changedAt(Instant.now())
                .note(note)
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Order {} status updated to {} by admin {}: {}", saved.getOrderId(), newStatus, adminId, note);
        return toResponse(saved);
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    private Order findOrderByIdentifier(String orderIdentifier) {
        if (orderIdentifier == null || orderIdentifier.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order identifier is required");
        }
        String clean = orderIdentifier.trim();
        if (clean.startsWith("#")) {
            clean = clean.substring(1);
        }

        try {
            UUID id = UUID.fromString(clean);
            Optional<Order> byId = orderRepository.findById(id);
            if (byId.isPresent()) {
                return byId.get();
            }
        } catch (IllegalArgumentException ignored) {
            // Not a UUID, fallback to orderNumber
        }

        Optional<Order> byNumber = orderRepository.findByOrderNumber(clean);
        if (byNumber.isPresent()) {
            return byNumber.get();
        }

        if (!clean.startsWith("#")) {
            Optional<Order> byHashNumber = orderRepository.findByOrderNumber("#" + clean);
            if (byHashNumber.isPresent()) {
                return byHashNumber.get();
            }
        }

        throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order not found: " + orderIdentifier);
    }

    private OrderStatus parseStatus(String statusStr) {
        if (statusStr == null || statusStr.isBlank() || "ALL".equalsIgnoreCase(statusStr.trim())) {
            return null;
        }
        try {
            return OrderStatus.valueOf(statusStr.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Invalid order status: " + statusStr);
        }
    }

    private <T> List<T> paginate(List<T> list, int page, int limit) {
        if (list == null || list.isEmpty()) {
            return List.of();
        }
        int validPage = Math.max(1, page);
        int validLimit = Math.max(1, Math.min(limit, 100));
        int fromIndex = (validPage - 1) * validLimit;
        if (fromIndex >= list.size()) {
            return List.of();
        }
        int toIndex = Math.min(fromIndex + validLimit, list.size());
        return list.subList(fromIndex, toIndex);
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

    private OrderResponse toResponse(Order order) {
        String paymentUrl = resolvePaymentUrlForExistingOrder(order, "127.0.0.1", "VNPAY");
        return toResponse(order, paymentUrl);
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

    public List<OrderResponse> getBuyerOrders(UUID buyerId, String status, int page, int limit) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }
        OrderStatus orderStatus = parseStatus(status);
        List<Order> orders = (orderStatus != null)
                ? orderRepository.findByUserIdAndStatus(buyerId, orderStatus)
                : orderRepository.findByUserId(buyerId);

        return paginate(orders, page, limit).stream()
                .map(o -> toResponse(o, null))
                .toList();
    }

    public OrderResponse getOrderDetail(UUID requestingUserId, String role, String orderId) {
        Order order = findOrderByIdentifier(orderId);

        if ("ADMIN".equalsIgnoreCase(role)) {
            // Platform admin can inspect any order
        } else if ("SELLER".equalsIgnoreCase(role)) {
            boolean ownsItem = order.getItems() != null && order.getItems().stream()
                    .anyMatch(item -> requestingUserId != null && requestingUserId.equals(item.getSellerId()));
            if (!ownsItem) {
                throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                        "You do not have permission to view this order");
            }
        } else {
            // Default: Buyer
            if (requestingUserId != null && !requestingUserId.equals(order.getUserId())) {
                throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                        "You do not have permission to view this order");
            }
        }

        String paymentUrl = resolvePaymentUrlForExistingOrder(order, "127.0.0.1", "VNPAY");
        return toResponse(order, paymentUrl);
    }

    @Transactional
    public OrderResponse cancelOrder(UUID requestingUserId, String role, String orderId, String reason) {
        Order order = findOrderByIdentifier(orderId);

        if (!"ADMIN".equalsIgnoreCase(role)) {
            if (requestingUserId != null && !requestingUserId.equals(order.getUserId())) {
                throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                        "You do not have permission to cancel this order");
            }
        }

        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_CANCELLED, "Order has already been cancelled");
        }
        if (order.getStatus() == OrderStatus.SHIPPED || order.getStatus() == OrderStatus.DELIVERED || order.getStatus() == OrderStatus.REFUNDED) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Order cannot be cancelled when status is " + order.getStatus());
        }

        OrderStatus oldStatus = order.getStatus();
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledAt(Instant.now());
        order.setCancelReason(reason != null && !reason.isBlank() ? reason.trim() : "Cancelled by user");
        order.setUpdatedAt(Instant.now());

        Order savedOrder = orderRepository.save(order);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(savedOrder.getOrderId())
                .oldStatus(oldStatus.name())
                .newStatus(OrderStatus.CANCELLED.name())
                .changedBy(requestingUserId)
                .changedAt(Instant.now())
                .note(order.getCancelReason())
                .build();
        orderStatusHistoryRepository.save(history);

        return toResponse(savedOrder, null);
    }

    public List<OrderResponse> getSellerOrders(UUID sellerId, String status, int page, int limit) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN, "Seller ID is required");
        }
        OrderStatus orderStatus = parseStatus(status);
        List<Order> orders = (orderStatus != null)
                ? orderRepository.findBySellerIdAndStatus(sellerId, orderStatus)
                : orderRepository.findBySellerId(sellerId);

        return paginate(orders, page, limit).stream()
                .map(o -> toResponse(o, null))
                .toList();
    }

    @Transactional
    public OrderResponse updateSellerOrderStatus(UUID sellerId, String orderId, String targetStatusStr, String note) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN, "Seller ID is required");
        }
        Order order = findOrderByIdentifier(orderId);

        boolean ownsItem = order.getItems() != null && order.getItems().stream()
                .anyMatch(item -> sellerId.equals(item.getSellerId()));
        if (!ownsItem) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to modify this order");
        }

        OrderStatus targetStatus;
        try {
            targetStatus = OrderStatus.valueOf(targetStatusStr.trim().toUpperCase());
        } catch (Exception e) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Invalid order status: " + targetStatusStr);
        }

        OrderStatus oldStatus = order.getStatus();
        order.setStatus(targetStatus);
        order.setUpdatedAt(Instant.now());
        if (targetStatus == OrderStatus.CANCELLED) {
            order.setCancelledAt(Instant.now());
            order.setCancelReason(note != null ? note : "Cancelled by seller");
        }

        Order savedOrder = orderRepository.save(order);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(savedOrder.getOrderId())
                .oldStatus(oldStatus.name())
                .newStatus(targetStatus.name())
                .changedBy(sellerId)
                .changedAt(Instant.now())
                .note(note)
                .build();
        orderStatusHistoryRepository.save(history);

        return toResponse(savedOrder, null);
    }

    public List<OrderResponse> getAdminOrders(String status, int page, int limit) {
        OrderStatus orderStatus = parseStatus(status);
        List<Order> orders = (orderStatus != null)
                ? orderRepository.findAllOrdersByStatus(orderStatus)
                : orderRepository.findAllOrders();

        return paginate(orders, page, limit).stream()
                .map(o -> toResponse(o, null))
                .toList();
    }

    @Transactional
    public OrderResponse updateAdminOrderStatus(UUID adminId, String orderId, String targetStatusStr, String note) {
        Order order = findOrderByIdentifier(orderId);

        OrderStatus targetStatus;
        try {
            targetStatus = OrderStatus.valueOf(targetStatusStr.trim().toUpperCase());
        } catch (Exception e) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Invalid order status: " + targetStatusStr);
        }

        OrderStatus oldStatus = order.getStatus();
        order.setStatus(targetStatus);
        order.setUpdatedAt(Instant.now());
        if (targetStatus == OrderStatus.CANCELLED) {
            order.setCancelledAt(Instant.now());
            order.setCancelReason(note != null ? note : "Cancelled by admin");
        }

        Order savedOrder = orderRepository.save(order);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(savedOrder.getOrderId())
                .oldStatus(oldStatus.name())
                .newStatus(targetStatus.name())
                .changedBy(adminId != null ? adminId : UUID.fromString("00000000-0000-0000-0000-000000000001"))
                .changedAt(Instant.now())
                .note(note)
                .build();
        orderStatusHistoryRepository.save(history);

        return toResponse(savedOrder, null);
    }

    private Order findOrderByIdentifier(String orderId) {
        if (orderId == null || orderId.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order ID is required");
        }
        try {
            UUID uuid = UUID.fromString(orderId.trim());
            return orderRepository.findById(uuid)
                    .or(() -> orderRepository.findByOrderNumber(orderId.trim()))
                    .orElseThrow(() -> new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order not found: " + orderId));
        } catch (IllegalArgumentException e) {
            return orderRepository.findByOrderNumber(orderId.trim())
                    .orElseThrow(() -> new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order not found: " + orderId));
        }
    }

    private OrderStatus parseStatus(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        try {
            return OrderStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private <T> List<T> paginate(List<T> list, int page, int limit) {
        if (list == null || list.isEmpty()) {
            return List.of();
        }
        int validPage = Math.max(page, 1);
        int validLimit = Math.max(limit, 1);
        int fromIndex = (validPage - 1) * validLimit;
        if (fromIndex >= list.size()) {
            return List.of();
        }
        int toIndex = Math.min(fromIndex + validLimit, list.size());
        return list.subList(fromIndex, toIndex);
    }
}