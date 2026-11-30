package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.nexus.commerce.application.dto.CanonicalShippingSnapshot;
import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.dto.ShippingQuoteResult;
import com.nexus.commerce.application.dto.request.CreateOrderRequest;
import com.nexus.commerce.application.dto.request.EnsureAuctionOrderRequest;
import com.nexus.commerce.application.dto.request.RequestOrderRefundRequest;
import com.nexus.commerce.application.dto.request.UpdateOrderShippingAddressRequest;
import com.nexus.commerce.application.dto.response.OrderItemResponse;
import com.nexus.commerce.application.dto.response.OrderReceiverDto;
import com.nexus.commerce.application.dto.response.OrderResponse;
import com.nexus.commerce.application.dto.response.OrderStatusHistoryResponse;
import com.nexus.commerce.application.dto.response.RefundOrderResponse;
import com.nexus.commerce.application.port.out.AuctionDepositClientPort;
import com.nexus.commerce.application.port.out.CartRepositoryPort;
import com.nexus.commerce.application.port.out.CatalogCategorySnapshot;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CheckoutRepositoryPort;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.application.port.out.UserAddressClientPort;
import com.nexus.commerce.application.port.out.UserAddressClientPort.UserAddressSnapshot;
import com.nexus.commerce.application.port.out.UserWalletClientPort;
import com.nexus.commerce.application.port.out.WalletEscrowResult;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.*;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaEntity;
import com.nexus.commerce.infrastructure.persistence.DisputeJpaRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Objects;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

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

    @Autowired(required = false)
    private OutboxEventRepository outboxEventRepository;

    @Autowired(required = false)
    private CatalogClientPort catalogClientPort;

    @Autowired(required = false)
    private PaymentRepository paymentRepository;

    @Autowired(required = false)
    private UserWalletClientPort userWalletClientPort;

    @Autowired(required = false)
    private DisputeJpaRepository disputeRepository;

    @Autowired(required = false)
    private AuctionDepositClientPort auctionDepositClientPort;

    @Autowired(required = false)
    private OrderStatusEventPublisher orderStatusEventPublisher;

    @Autowired(required = false)
    private UserAddressClientPort userAddressClientPort;

    @org.springframework.beans.factory.annotation.Value("${nexus.payment.order-timeout-minutes:15}")
    private int orderPaymentTimeoutMinutes = 15;

    public void setUserWalletClientPort(UserWalletClientPort userWalletClientPort) {
        this.userWalletClientPort = userWalletClientPort;
    }

    public void setDisputeRepository(DisputeJpaRepository disputeRepository) {
        this.disputeRepository = disputeRepository;
    }

    public void setAuctionDepositClientPort(AuctionDepositClientPort auctionDepositClientPort) {
        this.auctionDepositClientPort = auctionDepositClientPort;
    }

    public void setUserAddressClientPort(UserAddressClientPort userAddressClientPort) {
        this.userAddressClientPort = userAddressClientPort;
    }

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

        if (!"COD".equals(paymentMethod) && !"VNPAY".equals(paymentMethod) && !"QR_PAY".equals(paymentMethod) && !"WALLET".equals(paymentMethod)) {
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
            log.warn("Checkout {} is in status {}, expected CONFIRMED", checkoutSnapshot.getCheckoutId(), checkoutSnapshot.getStatus());
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Checkout session has not been confirmed");
        }

        if (checkoutSnapshot.getItems() == null || checkoutSnapshot.getItems().isEmpty()) {
            log.warn("Checkout {} has no items", checkoutSnapshot.getCheckoutId());
            throw new BusinessException(CommerceErrorCode.CART_EMPTY, "Cannot place order with an empty checkout session");
        }

        // 6. Validate Confirmed Shipping Snapshot (TD-12: Fixed Shipping Price after confirmation)
        if (checkoutSnapshot.getShippingFee() == null) {
            log.warn("Checkout {} missing confirmed shipping fee snapshot", checkoutSnapshot.getCheckoutId());
            throw new BusinessException(CommerceErrorCode.SHIPPING_FEE_NOT_CONFIRMED, "Shipping fee has not been confirmed");
        }

        String shippingAddress = checkoutSnapshot.getShippingAddress();

        if (shippingAddress == null || shippingAddress.isBlank()) {
            log.warn("Checkout {} missing shipping address snapshot", checkoutSnapshot.getCheckoutId());
            throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Shipping address has not been confirmed");
        }
        if (request.shippingAddress() != null && !request.shippingAddress().isBlank()
                && !request.shippingAddress().trim().equals(shippingAddress.trim())) {
            log.warn("Ignoring client-supplied shippingAddress override on placeOrder for checkout {}",
                    checkoutSnapshot.getCheckoutId());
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

        // 7b. Prefetch distinct product categories and primary images from Catalog (OUTSIDE DB Lock to avoid holding row locks during HTTP calls)
        Map<UUID, CatalogCategorySnapshot> prefetchedCategories = new HashMap<>();
        Map<UUID, String> prefetchedImageUrls = new HashMap<>();
        if (catalogClientPort != null && checkoutSnapshot.getItems() != null) {
            for (CheckoutItem ci : checkoutSnapshot.getItems()) {
                UUID productId = ci.getProductId();
                if (productId == null) {
                    continue;
                }
                if (!prefetchedCategories.containsKey(productId)) {
                    catalogClientPort.getProductCategory(productId)
                            .ifPresent(cat -> prefetchedCategories.put(productId, cat));
                }
                if (!prefetchedImageUrls.containsKey(productId)) {
                    catalogClientPort.getProductPrimaryImageUrl(productId)
                            .ifPresent(url -> prefetchedImageUrls.put(productId, url));
                }
            }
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
                if (checkout.getStatus() != CheckoutStatus.CONFIRMED) {
                    log.warn("Checkout {} not confirmed inside lock", checkout.getCheckoutId());
                    throw new BusinessException(CommerceErrorCode.CHECKOUT_NOT_CONFIRMED, "Checkout session has not been confirmed");
                }

                Optional<Order> afterLockExisting = orderRepository.findByCheckoutId(request.checkoutId());
                if (afterLockExisting.isPresent()) {
                    log.info("Order {} was already placed for checkout {}", afterLockExisting.get().getOrderId(), request.checkoutId());
                    return afterLockExisting.get();
                }

                Cart activeCart = checkout.getCartId() != null
                        ? cartRepositoryPort.findByIdWithLock(checkout.getCartId()).orElse(null)
                        : null;
                if (activeCart != null) {
                    validateCartMatchesCheckoutSnapshot(activeCart, checkout);
                }

                UUID orderId = UUID.randomUUID();
                String orderNumber = generateOrderNumber();
                Instant now = Instant.now();
                boolean requiresOnlinePayment = !"COD".equals(paymentMethod);
                int timeoutMinutes = orderPaymentTimeoutMinutes > 0 ? orderPaymentTimeoutMinutes : 15;
                Instant paymentDeadlineAt = requiresOnlinePayment
                        ? now.plus(timeoutMinutes, ChronoUnit.MINUTES)
                        : null;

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
                        .paymentDeadlineAt(paymentDeadlineAt)
                        .version(0)
                        .createdAt(now)
                        .updatedAt(now)
                        .items(new ArrayList<>())
                        .build();

                for (CheckoutItem ci : checkout.getItems()) {
                    String itemImageUrl = ci.getProductId() != null ? prefetchedImageUrls.get(ci.getProductId()) : null;
                    OrderItem oi = OrderItem.create(
                            orderId,
                            ci.getProductId(),
                            ci.getSkuId(),
                            ci.getSellerId(),
                            ci.getProductName(),
                            ci.getSkuCode(),
                            ci.getVariantName(),
                            itemImageUrl,
                            ci.getQuantity(),
                            ci.getUnitPrice(),
                            BigDecimal.ZERO
                    );
                    if (ci.getProductId() != null) {
                        CatalogCategorySnapshot cat = prefetchedCategories.get(ci.getProductId());
                        if (cat == null && catalogClientPort != null && !prefetchedCategories.containsKey(ci.getProductId())) {
                            cat = catalogClientPort.getProductCategory(ci.getProductId()).orElse(null);
                            if (cat != null) {
                                prefetchedCategories.put(ci.getProductId(), cat);
                            }
                        }
                        if (cat != null) {
                            oi.setCategoryId(cat.categoryId());
                            oi.setCategoryName(cat.categoryName());
                        }
                    }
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

                if (activeCart != null) {
                    List<CheckoutItem> purchasedItems = checkout.getItems() != null
                            ? checkout.getItems()
                            : List.of();
                    List<UUID> itemIdsToRemove = activeCart.getItems().stream()
                            .filter(cartItem -> isPurchasedCartItem(cartItem, purchasedItems))
                            .map(CartItem::getCartItemId)
                            .toList();

                    if (!itemIdsToRemove.isEmpty()) {
                        activeCart.removeItemsByIds(itemIdsToRemove);
                        for (UUID cartItemId : itemIdsToRemove) {
                            cartRepositoryPort.deleteCartItem(cartItemId);
                        }
                    }

                    if (activeCart.getItems().isEmpty()) {
                        activeCart.markConverted();
                        cartRepositoryPort.save(activeCart);
                        log.info("Marked cart {} as CONVERTED for order {}", activeCart.getCartId(), saved.getOrderId());
                    } else {
                        cartRepositoryPort.save(activeCart);
                        log.info("Removed {} purchased item(s) from cart {} for order {}; {} item(s) remain ACTIVE",
                                itemIdsToRemove.size(), activeCart.getCartId(), saved.getOrderId(), activeCart.getItems().size());
                    }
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
        } else if ("WALLET".equals(paymentMethod)) {
            try {
                savedOrder = executeWalletPaymentForOrder(savedOrder, buyerId);
            } catch (BusinessException ex) {
                log.warn("Wallet payment failed for order {}: {}", savedOrder.getOrderId(), ex.getMessage());
                throw ex;
            } catch (Exception ex) {
                log.error("Failed to process wallet payment for order {}: {}", savedOrder.getOrderId(), ex.getMessage(), ex);
                throw new BusinessException(CommerceErrorCode.WALLET_ESCROW_FAILED, "Lỗi trừ tiền ví ký quỹ: " + ex.getMessage());
            }
        }

        return toResponse(savedOrder, paymentUrl);
    }

    private void validateCartMatchesCheckoutSnapshot(Cart cart, Checkout checkout) {
        if (cart == null || cart.getItems() == null || cart.getItems().isEmpty()
                || checkout == null || checkout.getItems() == null || checkout.getItems().isEmpty()) {
            return;
        }
        for (CheckoutItem purchased : checkout.getItems()) {
            CartItem matchingCartItem = cart.getItems().stream()
                    .filter(ci -> doesCartItemMatchCheckoutItem(ci, purchased))
                    .findFirst()
                    .orElse(null);
            if (matchingCartItem != null && matchingCartItem.getQuantity() != purchased.getQuantity()) {
                log.warn("Checkout {} snapshot qty ({}) diverged from active cart qty ({}) for SKU {}. Rejecting stale checkout.",
                        checkout.getCheckoutId(), purchased.getQuantity(), matchingCartItem.getQuantity(), purchased.getSkuId());
                if (checkoutExpirationHelper != null) {
                    checkoutExpirationHelper.markExpiredInSeparateTransaction(checkout.getCheckoutId());
                }
                throw new BusinessException(CommerceErrorCode.CHECKOUT_EXPIRED,
                        "Cart item quantity changed after checkout was initialized. Please refresh checkout.");
            }
        }
    }

    private boolean isPurchasedCartItem(CartItem cartItem, List<CheckoutItem> purchasedItems) {
        if (cartItem == null || purchasedItems == null || purchasedItems.isEmpty()) {
            return false;
        }
        return purchasedItems.stream()
                .anyMatch(purchased -> doesCartItemMatchCheckoutItem(cartItem, purchased)
                        && cartItem.getQuantity() == purchased.getQuantity());
    }

    private boolean doesCartItemMatchCheckoutItem(CartItem cartItem, CheckoutItem purchased) {
        if (cartItem == null || purchased == null) {
            return false;
        }
        if (cartItem.getSkuId() != null && purchased.getSkuId() != null) {
            boolean sameSku = cartItem.getSkuId().equals(purchased.getSkuId());
            if (cartItem.getProductId() != null && purchased.getProductId() != null) {
                return sameSku && cartItem.getProductId().equals(purchased.getProductId());
            }
            return sameSku;
        }
        return cartItem.getProductId() != null && cartItem.getProductId().equals(purchased.getProductId());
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

    private final ObjectMapper objectMapper = new ObjectMapper()
            .findAndRegisterModules()
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

    private OrderReceiverDto parseReceiver(String shippingAddressJson) {
        if (shippingAddressJson == null || shippingAddressJson.isBlank()) {
            return null;
        }
        try {
            JsonNode n = objectMapper.readTree(shippingAddressJson);
            String fullName = n.path("fullName").asText(n.path("recipientName").asText(null));
            String phone = n.path("phone").asText(null);
            String street = n.path("street").asText(n.path("address").asText(null));
            String ward = n.path("ward").asText(null);
            String district = n.path("district").asText(null);
            String city = n.path("city").asText(n.path("province").asText(null));
            String country = n.path("country").asText("VN");
            return new OrderReceiverDto(fullName, phone, street, ward, district, city, country);
        } catch (Exception ex) {
            return new OrderReceiverDto(null, null, shippingAddressJson, null, null, null, "VN");
        }
    }

    public OrderResponse toOrderResponse(Order order) {
        return toResponse(order, null);
    }

    private OrderResponse toResponse(Order order, String paymentUrl) {
        return toResponse(order, paymentUrl, null, null);
    }

    private List<OrderResponse> toResponsesBatch(List<Order> orders) {
        if (orders == null || orders.isEmpty()) {
            return List.of();
        }
        List<UUID> orderIds = orders.stream()
                .map(Order::getOrderId)
                .filter(Objects::nonNull)
                .toList();
        Map<UUID, List<OrderStatusHistory>> historyByOrderId = Map.of();
        if (!orderIds.isEmpty()) {
            try {
                historyByOrderId = orderStatusHistoryRepository.findByOrderIdIn(orderIds).stream()
                        .collect(java.util.stream.Collectors.groupingBy(OrderStatusHistory::getOrderId));
            } catch (Exception e) {
                log.warn("Failed to batch-load status histories for {} orders: {}", orderIds.size(), e.getMessage());
            }
        }
        Map<UUID, String> paymentMethodByOrderId = new HashMap<>();
        if (!orderIds.isEmpty() && paymentRepository != null) {
            try {
                for (Payment p : paymentRepository.findLatestByOrderIds(orderIds)) {
                    if (p.getOrderId() == null) continue;
                    String method = (p.getMethod() != null && !p.getMethod().isBlank())
                            ? p.getMethod().trim().toUpperCase()
                            : (p.getProvider() != null && !p.getProvider().isBlank() ? p.getProvider().trim().toUpperCase() : "COD");
                    paymentMethodByOrderId.put(p.getOrderId(), method);
                }
            } catch (Exception e) {
                log.warn("Failed to batch-load payment methods for {} orders: {}", orderIds.size(), e.getMessage());
            }
        }
        final Map<UUID, List<OrderStatusHistory>> resolvedMap = historyByOrderId;
        final Map<UUID, String> resolvedPayments = paymentMethodByOrderId;
        final boolean hasBatchPayment = paymentRepository != null;
        return orders.stream()
                .map(o -> toResponse(
                        o,
                        null,
                        resolvedMap.getOrDefault(o.getOrderId(), List.of()),
                        hasBatchPayment ? resolvedPayments.getOrDefault(o.getOrderId(), "COD") : null
                ))
                .toList();
    }

    private OrderResponse toResponse(
            Order order,
            String paymentUrl,
            List<OrderStatusHistory> preloadedHistory,
            String preloadedPaymentMethod
    ) {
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

        List<OrderStatusHistoryResponse> historyResponses = List.of();
        try {
            List<OrderStatusHistory> historyList = preloadedHistory != null
                    ? preloadedHistory
                    : orderStatusHistoryRepository.findByOrderId(order.getOrderId());
            if (historyList != null && !historyList.isEmpty()) {
                historyResponses = historyList.stream()
                        .map(h -> {
                            OrderStatus oldSt = parseStatus(h.getOldStatus());
                            OrderStatus newSt = parseStatus(h.getNewStatus());
                            return new OrderStatusHistoryResponse(
                                    h.getHistoryId(),
                                    h.getOldStatus(),
                                    oldSt != null ? oldSt.getLabelVi() : h.getOldStatus(),
                                    h.getNewStatus(),
                                    newSt != null ? newSt.getLabelVi() : h.getNewStatus(),
                                    h.getChangedBy(),
                                    h.getActorRole(),
                                    h.getChangedAt(),
                                    h.getNote()
                            );
                        })
                        .toList();
            }
        } catch (Exception e) {
            log.warn("Failed to load status history for order {}: {}", order.getOrderId(), e.getMessage());
        }

        OrderReceiverDto receiver = parseReceiver(order.getShippingAddress());
        String statusLabel = order.getStatus() != null ? order.getStatus().getLabelVi() : null;
        String paymentMethod = preloadedPaymentMethod != null ? preloadedPaymentMethod : resolvePaymentMethod(order);
        BigDecimal auctionDepositAmount = resolvePendingAuctionDeposit(order);

        return new OrderResponse(
                order.getOrderId(),
                order.getOrderNumber(),
                order.getCheckoutId(),
                order.getUserId(),
                order.getSource(),
                order.getStatus(),
                statusLabel,
                order.getCurrency(),
                order.getSubtotal(),
                order.getTaxAmount(),
                order.getDiscountAmount(),
                order.getShippingFee(),
                order.getTotalAmount(),
                order.getShippingAddress(),
                receiver,
                order.getCarrierCode(),
                order.getCarrierServiceCode(),
                order.getTrackingNumber(),
                order.isStatusLockedByAdmin(),
                itemResponses,
                historyResponses,
                order.getPaymentDeadlineAt(),
                order.getPaidAt(),
                order.getCancelledAt(),
                order.getCancelReason(),
                order.getCompletedAt(),
                order.getCreatedAt(),
                order.getUpdatedAt(),
                paymentUrl,
                paymentMethod,
                order.getAuctionId(),
                auctionDepositAmount
        );
    }

    private BigDecimal resolvePendingAuctionDeposit(Order order) {
        if (order == null
                || order.getAuctionId() == null
                || order.getUserId() == null
                || order.getStatus() != OrderStatus.PENDING_PAYMENT
                || auctionDepositClientPort == null) {
            return BigDecimal.ZERO;
        }
        try {
            BigDecimal held = auctionDepositClientPort.getHeldDepositAmount(order.getAuctionId(), order.getUserId());
            if (held == null || held.compareTo(BigDecimal.ZERO) <= 0) {
                return BigDecimal.ZERO;
            }
            if (order.getTotalAmount() != null && held.compareTo(order.getTotalAmount()) > 0) {
                return order.getTotalAmount();
            }
            return held;
        } catch (Exception ex) {
            log.warn("Could not resolve pending auction deposit for order {}: {}", order.getOrderId(), ex.getMessage());
            return BigDecimal.ZERO;
        }
    }

    private String resolvePaymentMethod(Order order) {
        if (order == null || order.getOrderId() == null || paymentRepository == null) {
            return "COD";
        }
        return paymentRepository.findLatestByOrderId(order.getOrderId())
                .map(p -> {
                    if (p.getMethod() != null && !p.getMethod().isBlank()) return p.getMethod().trim().toUpperCase();
                    if (p.getProvider() != null && !p.getProvider().isBlank()) return p.getProvider().trim().toUpperCase();
                    return "COD";
                })
                .orElse("COD");
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getBuyerOrders(UUID buyerId, String status, int page, int limit) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }
        OrderStatus orderStatus = parseStatus(status);
        if (orderRepository.supportsNativePagination()) {
            List<Order> orders = (orderStatus != null)
                    ? orderRepository.findByUserIdAndStatus(buyerId, orderStatus, page, limit)
                    : orderRepository.findByUserId(buyerId, page, limit);
            return toResponsesBatch(orders);
        }
        List<Order> orders = (orderStatus != null)
                ? orderRepository.findByUserIdAndStatus(buyerId, orderStatus)
                : orderRepository.findByUserId(buyerId);

        return toResponsesBatch(paginate(orders, page, limit));
    }

    @Transactional
    public OrderResponse getOrderDetail(UUID requestingUserId, String role, String orderId) {
        Order order = findOrderByIdentifier(orderId);

        if ("ADMIN".equalsIgnoreCase(role)) {
            // Platform admin can inspect any order
        } else if (requestingUserId != null && requestingUserId.equals(order.getUserId())) {
            // Requesting user is the buyer who placed this order (applicable for BUYER or SELLER acting as buyer)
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

        if ((order.getShippingAddress() == null || order.getShippingAddress().isBlank())
                && order.getUserId() != null) {
            String backfilledAddress = resolveAuctionShippingAddressSnapshot(order.getUserId(), null, null);
            if (backfilledAddress != null && !backfilledAddress.isBlank()) {
                order.setShippingAddress(backfilledAddress);
                order.setUpdatedAt(Instant.now());
                order = orderRepository.save(order);
            }
        }

        String paymentUrl = resolvePaymentUrlForExistingOrder(order, "127.0.0.1", "VNPAY");
        return toResponse(order, paymentUrl);
    }

    public OrderResponse ensureAuctionOrder(UUID buyerId, EnsureAuctionOrderRequest req, String clientIp) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }
        if (req == null || req.auctionId() == null) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "auctionId is required");
        }

        UUID auctionId = req.auctionId();
        String idempotencyKey = "AUCTION-" + auctionId;
        String effectiveClientIp = (clientIp != null && !clientIp.isBlank()) ? clientIp : "127.0.0.1";
        boolean hasExplicitAddressOverride = req.shippingAddressId() != null || req.shippingAddress() != null;

        Optional<Order> existingOpt = orderRepository.findByAuctionId(auctionId)
                .or(() -> orderRepository.findByIdempotencyKey(idempotencyKey));
        if (existingOpt.isPresent()) {
            Order existing = existingOpt.get();
            if (existing.getUserId() != null && !buyerId.equals(existing.getUserId())) {
                throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                        "You do not have permission to access this auction order");
            }
            boolean missingAddress = existing.getShippingAddress() == null || existing.getShippingAddress().isBlank();
            boolean canOverridePendingAddress = hasExplicitAddressOverride && existing.getStatus() == OrderStatus.PENDING_PAYMENT;
            if (missingAddress || canOverridePendingAddress) {
                String resolvedAddressJson = resolveAuctionShippingAddressSnapshot(
                        buyerId, req.shippingAddressId(), req.shippingAddress());
                if (resolvedAddressJson != null && !resolvedAddressJson.isBlank()) {
                    existing.setShippingAddress(resolvedAddressJson);
                    existing.setUpdatedAt(Instant.now());
                    existing = orderRepository.save(existing);
                }
            }
            String paymentUrl = resolvePaymentUrlForExistingOrder(existing, effectiveClientIp, "VNPAY");
            return toResponse(existing, paymentUrl);
        }

        if (req.finalPrice() == null || req.finalPrice().compareTo(BigDecimal.ZERO) <= 0
                || req.productId() == null || req.skuId() == null || req.sellerId() == null) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND,
                    "Đơn hàng cho phiên đấu giá đang được khởi tạo, vui lòng thử lại sau giây lát");
        }

        String resolvedShippingAddress = resolveAuctionShippingAddressSnapshot(
                buyerId, req.shippingAddressId(), req.shippingAddress());

        Order savedOrder;
        try {
            savedOrder = transactionTemplate.execute(status -> {
                Optional<Order> insideOpt = orderRepository.findByAuctionId(auctionId)
                        .or(() -> orderRepository.findByIdempotencyKey(idempotencyKey));
                if (insideOpt.isPresent()) {
                    Order existingInside = insideOpt.get();
                    if ((existingInside.getShippingAddress() == null || existingInside.getShippingAddress().isBlank())
                            && resolvedShippingAddress != null && !resolvedShippingAddress.isBlank()) {
                        existingInside.setShippingAddress(resolvedShippingAddress);
                        existingInside.setUpdatedAt(Instant.now());
                        existingInside = orderRepository.save(existingInside);
                    }
                    return existingInside;
                }

                Instant now = Instant.now();
                Instant paymentDeadlineAt = req.paymentDeadlineAt() != null
                        ? req.paymentDeadlineAt()
                        : now.plus(Duration.ofHours(24));
                String productName = (req.productName() != null && !req.productName().isBlank())
                        ? req.productName().trim()
                        : "Auction Item #" + auctionId.toString().substring(0, 8);

                UUID orderId = UUID.randomUUID();
                String orderNumber = generateAuctionOrderNumber(auctionId);

                Order order = Order.builder()
                        .orderId(orderId)
                        .orderNumber(orderNumber)
                        .idempotencyKey(idempotencyKey)
                        .source("AUCTION")
                        .checkoutId(null)
                        .userId(buyerId)
                        .auctionId(auctionId)
                        .status(OrderStatus.PENDING_PAYMENT)
                        .currency("VND")
                        .subtotal(req.finalPrice())
                        .taxAmount(BigDecimal.ZERO)
                        .discountAmount(BigDecimal.ZERO)
                        .shippingFee(BigDecimal.ZERO)
                        .totalAmount(req.finalPrice())
                        .shippingAddress(resolvedShippingAddress)
                        .paymentDeadlineAt(paymentDeadlineAt)
                        .version(0)
                        .createdAt(now)
                        .updatedAt(now)
                        .items(new ArrayList<>())
                        .build();

                OrderItem item = OrderItem.create(
                        orderId,
                        req.productId(),
                        req.skuId(),
                        req.sellerId(),
                        productName,
                        null,
                        null,
                        req.imageUrl(),
                        1,
                        req.finalPrice(),
                        BigDecimal.ZERO
                );
                if (catalogClientPort != null) {
                    catalogClientPort.getProductCategory(req.productId()).ifPresent(cat -> {
                        item.setCategoryId(cat.categoryId());
                        item.setCategoryName(cat.categoryName());
                    });
                }
                order.addItem(item);

                Order persisted = orderRepository.save(order);

                OrderStatusHistory history = OrderStatusHistory.builder()
                        .historyId(UUID.randomUUID())
                        .orderId(persisted.getOrderId())
                        .oldStatus(null)
                        .newStatus(OrderStatus.PENDING_PAYMENT.name())
                        .changedBy(buyerId)
                        .actorRole("BUYER")
                        .changedAt(now)
                        .note("Auction order ensured from settlement view (auctionId=" + auctionId + ")")
                        .build();
                orderStatusHistoryRepository.save(history);

                return persisted;
            });
        } catch (DataIntegrityViolationException ex) {
            Order raceOrder = orderRepository.findByAuctionId(auctionId)
                    .or(() -> orderRepository.findByIdempotencyKey(idempotencyKey))
                    .orElseThrow(() -> ex);
            if (raceOrder.getUserId() != null && !buyerId.equals(raceOrder.getUserId())) {
                throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                        "You do not have permission to access this auction order");
            }
            savedOrder = raceOrder;
        }

        if (savedOrder.getUserId() != null && !buyerId.equals(savedOrder.getUserId())) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to access this auction order");
        }
        if ((savedOrder.getShippingAddress() == null || savedOrder.getShippingAddress().isBlank())
                && resolvedShippingAddress != null && !resolvedShippingAddress.isBlank()) {
            savedOrder.setShippingAddress(resolvedShippingAddress);
            savedOrder.setUpdatedAt(Instant.now());
            savedOrder = orderRepository.save(savedOrder);
        }

        String paymentUrl = resolvePaymentUrlForExistingOrder(savedOrder, effectiveClientIp, "VNPAY");
        return toResponse(savedOrder, paymentUrl);
    }

    @Transactional
    public OrderResponse updateOrderShippingAddress(
            UUID buyerId,
            String orderId,
            UpdateOrderShippingAddressRequest request
    ) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }
        Order order = findOrderByIdentifier(orderId);
        if (order.getUserId() != null && !buyerId.equals(order.getUserId())) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to update shipping address for this order");
        }
        if (order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Shipping address can only be updated while order is PENDING_PAYMENT");
        }

        UUID addressId = request != null ? request.shippingAddressId() : null;
        ShippingAddressDto rawAddress = request != null ? request.shippingAddress() : null;
        String resolvedJson = resolveAuctionShippingAddressSnapshot(buyerId, addressId, rawAddress);
        if (resolvedJson == null || resolvedJson.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Valid shipping address or saved default address is required");
        }

        order.setShippingAddress(resolvedJson);
        order.setUpdatedAt(Instant.now());
        Order saved = orderRepository.save(order);
        String paymentUrl = resolvePaymentUrlForExistingOrder(saved, "127.0.0.1", "VNPAY");
        return toResponse(saved, paymentUrl);
    }

    private String resolveAuctionShippingAddressSnapshot(
            UUID buyerId,
            UUID shippingAddressId,
            ShippingAddressDto rawAddress
    ) {
        try {
            if (shippingAddressId != null && userAddressClientPort != null) {
                Optional<UserAddressSnapshot> byId = userAddressClientPort.getUserAddress(buyerId, shippingAddressId);
                if (byId.isPresent()) {
                    return serializeUserAddressSnapshot(byId.get(), "USER_SERVICE_SAVED");
                }
            }
            if (rawAddress != null
                    && rawAddress.fullName() != null && !rawAddress.fullName().isBlank()
                    && rawAddress.phone() != null && !rawAddress.phone().isBlank()
                    && rawAddress.street() != null && !rawAddress.street().isBlank()
                    && rawAddress.city() != null && !rawAddress.city().isBlank()) {
                ShippingAddressDto sanitized = new ShippingAddressDto(
                        rawAddress.fullName().trim(),
                        rawAddress.phone().trim(),
                        rawAddress.street().trim(),
                        rawAddress.ward() != null && !rawAddress.ward().isBlank() ? rawAddress.ward().trim() : null,
                        rawAddress.district() != null && !rawAddress.district().isBlank() ? rawAddress.district().trim() : null,
                        rawAddress.city().trim(),
                        rawAddress.country()
                );
                CanonicalShippingSnapshot snapshot = CanonicalShippingSnapshot.builder()
                        .fullName(sanitized.fullName())
                        .phone(sanitized.phone())
                        .street(sanitized.street())
                        .ward(sanitized.ward())
                        .district(sanitized.district())
                        .city(sanitized.city())
                        .country(sanitized.country())
                        .fullAddress(sanitized.toFullAddressString())
                        .verificationStatus("UNVERIFIED")
                        .snapshotSource("AUCTION_SETTLEMENT_REQUEST")
                        .resolvedAt(Instant.now())
                        .build();
                return objectMapper.writeValueAsString(snapshot);
            }
            if (userAddressClientPort != null && buyerId != null) {
                Optional<UserAddressSnapshot> defaultOpt = userAddressClientPort.getDefaultUserAddress(buyerId);
                if (defaultOpt.isPresent()) {
                    return serializeUserAddressSnapshot(defaultOpt.get(), "USER_SERVICE_DEFAULT");
                }
            }
        } catch (Exception ex) {
            log.warn("Could not resolve shipping address snapshot for buyer {}: {}", buyerId, ex.getMessage());
        }
        return null;
    }

    private String serializeUserAddressSnapshot(UserAddressSnapshot saved, String snapshotSource) throws Exception {
        if (saved == null) {
            return null;
        }
        ShippingAddressDto authoritativeDto = new ShippingAddressDto(
                saved.recipientName(),
                saved.phoneNumber(),
                saved.streetAddress(),
                saved.ward(),
                null,
                saved.province(),
                saved.country()
        );
        String computedFullAddress = (saved.fullAddress() != null && !saved.fullAddress().isBlank())
                ? saved.fullAddress()
                : authoritativeDto.toFullAddressString();
        boolean userOwnedCoordinates = "USER_GPS".equalsIgnoreCase(saved.mapProvider());

        CanonicalShippingSnapshot snapshot = CanonicalShippingSnapshot.builder()
                .shippingAddressId(saved.addressId())
                .addressType(saved.addressType())
                .fullName(saved.recipientName())
                .phone(saved.phoneNumber())
                .street(saved.streetAddress())
                .addressDetail(saved.addressDetail())
                .ward(saved.ward())
                .district(null)
                .city(saved.province())
                .country(authoritativeDto.country())
                .fullAddress(computedFullAddress)
                .formattedAddress(null)
                .provinceCode(saved.provinceCode())
                .wardCode(saved.wardCode())
                .ghnProvinceId(saved.ghnProvinceId())
                .ghnWardId(saved.ghnWardId())
                .ghnMappingStatus(saved.ghnMappingStatus())
                .adminCatalogVersion(saved.adminCatalogVersion())
                .verificationStatus(saved.verificationStatus())
                .verificationProvider(saved.verificationProvider())
                .locationPrecision(saved.locationPrecision())
                .spatialVerificationStatus(saved.spatialVerificationStatus())
                .verifiedAt(saved.verifiedAt())
                .verifiedStreetAddress(saved.verifiedStreetAddress())
                .latitude(userOwnedCoordinates ? saved.latitude() : null)
                .longitude(userOwnedCoordinates ? saved.longitude() : null)
                .providerPlaceId(saved.providerPlaceId())
                .mapProvider(saved.mapProvider())
                .snapshotSource(snapshotSource)
                .resolvedAt(Instant.now())
                .build();
        return objectMapper.writeValueAsString(snapshot);
    }

    private String generateAuctionOrderNumber(UUID auctionId) {
        String dateStr = LocalDate.now().format(DateTimeFormatter.BASIC_ISO_DATE);
        String cleanAuction = auctionId.toString().replace("-", "").toUpperCase();
        String shortTail = cleanAuction.length() >= 8 ? cleanAuction.substring(cleanAuction.length() - 8) : cleanAuction;
        String uniqueSuffix = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String candidate = "ORD-AUC-" + dateStr + "-" + shortTail + "-" + uniqueSuffix;
        while (orderRepository.findByOrderNumber(candidate).isPresent()) {
            uniqueSuffix = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
            candidate = "ORD-AUC-" + dateStr + "-" + shortTail + "-" + uniqueSuffix;
        }
        return candidate;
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
        String actorRole = "ADMIN".equalsIgnoreCase(role) ? "ADMIN" : "BUYER";
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelledAt(Instant.now());
        order.setCancelReason(reason != null && !reason.isBlank() ? reason.trim() : "Cancelled by user");
        order.setUpdatedAt(Instant.now());

        Order savedOrder = orderRepository.save(order);

        cancelPendingPaymentsForOrder(savedOrder.getOrderId(), "ORDER_CANCELLED",
                "Cancelled because order was cancelled by " + actorRole);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(savedOrder.getOrderId())
                .oldStatus(oldStatus != null ? oldStatus.name() : null)
                .newStatus(OrderStatus.CANCELLED.name())
                .changedBy(requestingUserId)
                .actorRole(actorRole)
                .changedAt(Instant.now())
                .note(order.getCancelReason())
                .build();
        orderStatusHistoryRepository.save(history);

        if (outboxEventRepository != null) {
            String reasonCode;
            if ("ADMIN".equals(actorRole)) {
                reasonCode = "ADMIN_CANCELLED";
            } else if ((savedOrder.getAuctionId() != null || "AUCTION".equalsIgnoreCase(savedOrder.getSource()))
                    && oldStatus == OrderStatus.PENDING_PAYMENT) {
                reasonCode = "BUYER_REFUSED_PAYMENT";
            } else {
                reasonCode = "BUYER_CANCELLED";
            }
            emitCancelledOrderOutbox(savedOrder, order.getCancelReason(), actorRole, reasonCode);
        }
        if (orderStatusEventPublisher != null) {
            orderStatusEventPublisher.publish(savedOrder, oldStatus, OrderStatus.CANCELLED, actorRole, order.getCancelReason());
        }

        return toResponse(savedOrder, null);
    }

    private void cancelPendingPaymentsForOrder(UUID orderId, String failureCode, String failureReason) {
        if (paymentRepository == null || orderId == null) {
            return;
        }
        Instant now = Instant.now();
        for (Payment existing : paymentRepository.findAllByOrderId(orderId)) {
            if (existing.getStatus() == PaymentStatus.PENDING) {
                existing.setStatus(PaymentStatus.CANCELLED);
                existing.setFailureCode(failureCode);
                existing.setFailureReason(failureReason);
                existing.setUpdatedAt(now);
                paymentRepository.save(existing);
            }
        }
    }

    private void emitCancelledOrderOutbox(Order order, String reason) {
        emitCancelledOrderOutbox(order, reason, null, null);
    }

    private void emitCancelledOrderOutbox(Order order, String reason, String cancelledByRole, String reasonCode) {
        try {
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
            payload.put("reason", reason);
            if (cancelledByRole != null && !cancelledByRole.isBlank()) {
                payload.put("cancelledByRole", cancelledByRole);
                payload.put("actorRole", cancelledByRole);
            }
            if (reasonCode != null && !reasonCode.isBlank()) {
                payload.put("reasonCode", reasonCode);
            }
            if (order.getItems() != null && !order.getItems().isEmpty()) {
                List<Map<String, Object>> itemPayloads = order.getItems().stream()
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
                payload.put("items", itemPayloads);
            }
            payload.put("cancelledAt", Instant.now().toString());

            OutboxEvent outboxEvent = OutboxEvent.builder()
                    .id(UUID.randomUUID())
                    .eventType("order.cancelled.v1")
                    .aggregateType("ORDER")
                    .aggregateId(order.getOrderId())
                    .payload(objectMapper.writeValueAsString(payload))
                    .createdAt(Instant.now())
                    .build();
            outboxEventRepository.save(outboxEvent);
        } catch (Exception e) {
            log.warn("Failed to record order.cancelled.v1 outbox event for order {}: {}", order.getOrderId(), e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getSellerOrders(UUID sellerId, String status, int page, int limit) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN, "Seller ID is required");
        }
        OrderStatus orderStatus = parseStatus(status);
        if (orderRepository.supportsNativePagination()) {
            List<Order> orders = (orderStatus != null)
                    ? orderRepository.findBySellerIdAndStatus(sellerId, orderStatus, page, limit)
                    : orderRepository.findBySellerId(sellerId, page, limit);
            return toResponsesBatch(orders);
        }
        List<Order> orders = (orderStatus != null)
                ? orderRepository.findBySellerIdAndStatus(sellerId, orderStatus)
                : orderRepository.findBySellerId(sellerId);

        return toResponsesBatch(paginate(orders, page, limit));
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

        boolean isCod = "COD".equalsIgnoreCase(resolvePaymentMethod(order));
        if (!OrderStatusPolicy.canSellerTransition(order.getStatus(), targetStatus, isCod)) {
            String fromLabel = order.getStatus() != null ? order.getStatus().getLabelVi() : String.valueOf(order.getStatus());
            String toLabel = targetStatus.getLabelVi();
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Người bán không thể chuyển trạng thái từ [" + fromLabel + "] sang [" + toLabel + "]");
        }

        OrderStatus oldStatus = order.getStatus();
        order.setStatus(targetStatus);
        order.setUpdatedAt(Instant.now());
        if (targetStatus == OrderStatus.CANCELLED) {
            order.setCancelledAt(Instant.now());
            order.setCancelReason(note != null && !note.isBlank() ? note : "Cancelled by seller");
        }

        Order savedOrder = orderRepository.save(order);

        if (targetStatus == OrderStatus.CANCELLED && oldStatus != OrderStatus.CANCELLED) {
            cancelPendingPaymentsForOrder(savedOrder.getOrderId(), "ORDER_CANCELLED", savedOrder.getCancelReason());
            if (outboxEventRepository != null) {
                emitCancelledOrderOutbox(savedOrder, savedOrder.getCancelReason(), "SELLER", "SELLER_CANCELLED");
            }
        }

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(savedOrder.getOrderId())
                .oldStatus(oldStatus != null ? oldStatus.name() : null)
                .newStatus(targetStatus.name())
                .changedBy(sellerId)
                .actorRole("SELLER")
                .changedAt(Instant.now())
                .note(note)
                .build();
        orderStatusHistoryRepository.save(history);

        if (orderStatusEventPublisher != null) {
            orderStatusEventPublisher.publish(savedOrder, oldStatus, targetStatus, "SELLER", note);
        }

        return toResponse(savedOrder, null);
    }

    @Transactional(readOnly = true)
    public AuctionOrderReference getAuctionOrderReference(UUID auctionId) {
        return orderRepository.findByAuctionId(auctionId)
                .map(order -> new AuctionOrderReference(order.getOrderId(), order.getOrderNumber(), order.getStatus()))
                .orElseGet(() -> new AuctionOrderReference(null, null, null));
    }

    public record AuctionOrderReference(UUID id, String orderNumber, OrderStatus status) {}

    @Transactional(readOnly = true)
    public List<OrderResponse> getAdminOrders(String status, int page, int limit) {
        OrderStatus orderStatus = parseStatus(status);
        if (orderRepository.supportsNativePagination()) {
            List<Order> orders = (orderStatus != null)
                    ? orderRepository.findAllOrdersByStatus(orderStatus, page, limit)
                    : orderRepository.findAllOrders(page, limit);
            return toResponsesBatch(orders);
        }
        List<Order> orders = (orderStatus != null)
                ? orderRepository.findAllOrdersByStatus(orderStatus)
                : orderRepository.findAllOrders();

        return toResponsesBatch(paginate(orders, page, limit));
    }

    @Transactional
    public OrderResponse updateAdminOrderStatus(UUID adminId, String orderId, String targetStatusStr, String note) {
        return updateAdminOrderStatus(adminId, orderId, targetStatusStr, note, false);
    }

    @Transactional
    public OrderResponse updateAdminOrderStatus(UUID adminId, String orderId, String targetStatusStr, String note, Boolean resumeCarrierSync) {
        String trimmedNote = note == null ? "" : note.trim();
        String historyNote = trimmedNote.isEmpty() ? null : trimmedNote;
        String effectiveReason = trimmedNote.isEmpty() ? "Cập nhật bởi quản trị viên" : trimmedNote;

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

        if (Boolean.TRUE.equals(resumeCarrierSync)) {
            order.setStatusLockedByAdmin(false);
        } else {
            order.setStatusLockedByAdmin(true);
        }

        if (targetStatus == OrderStatus.CANCELLED) {
            order.setCancelledAt(Instant.now());
            order.setCancelReason(effectiveReason);
        } else if (targetStatus == OrderStatus.PAID) {
            if (order.getPaidAt() == null) {
                order.setPaidAt(Instant.now());
            }
        } else if (targetStatus == OrderStatus.DELIVERED) {
            if (order.getCompletedAt() == null) {
                order.setCompletedAt(Instant.now());
            }
            if (oldStatus != OrderStatus.DELIVERED) {
                disburseOrderToSeller(order);
            }
        } else if (targetStatus == OrderStatus.REFUNDED) {
            if (oldStatus != OrderStatus.REFUNDED) {
                refundOrderToBuyer(order, effectiveReason);
            }
        }

        Order savedOrder = orderRepository.save(order);

        if (targetStatus == OrderStatus.CANCELLED && oldStatus != OrderStatus.CANCELLED) {
            cancelPendingPaymentsForOrder(savedOrder.getOrderId(), "ORDER_CANCELLED", savedOrder.getCancelReason());
            if (outboxEventRepository != null) {
                emitCancelledOrderOutbox(savedOrder, savedOrder.getCancelReason(), "ADMIN", "ADMIN_CANCELLED");
            }
        }

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(savedOrder.getOrderId())
                .oldStatus(oldStatus != null ? oldStatus.name() : null)
                .newStatus(targetStatus.name())
                .changedBy(adminId != null ? adminId : UUID.fromString("00000000-0000-0000-0000-000000000001"))
                .actorRole("ADMIN")
                .changedAt(Instant.now())
                .note(historyNote)
                .build();
        orderStatusHistoryRepository.save(history);

        if (orderStatusEventPublisher != null) {
            orderStatusEventPublisher.publish(savedOrder, oldStatus, targetStatus, "ADMIN", historyNote);
        }

        return toResponse(savedOrder, null);
    }

    @Transactional
    public OrderResponse payOrderWithWallet(UUID buyerId, String orderId) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Buyer ID is required");
        }
        Order order = findOrderByIdentifier(orderId);
        if (order.getUserId() != null && !buyerId.equals(order.getUserId())) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to pay for this order");
        }
        if (order.getStatus() == OrderStatus.PAID) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_ALREADY_PAID);
        }
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_CANCELLED);
        }
        if (order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Đơn hàng không ở trạng thái chờ thanh toán");
        }
        if (order.getPaymentDeadlineAt() != null && Instant.now().isAfter(order.getPaymentDeadlineAt())) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_PAYMENT_EXPIRED,
                    "Đơn hàng đã hết thời hạn thanh toán");
        }

        Order paidOrder = executeWalletPaymentForOrder(order, buyerId);
        return toResponse(paidOrder, null);
    }

    public Order executeWalletPaymentForOrder(Order order, UUID buyerId) {
        if (userWalletClientPort == null) {
            log.warn("userWalletClientPort not available, skipping wallet escrow debit for order {}", order.getOrderId());
            return order;
        }

        BigDecimal heldDeposit = BigDecimal.ZERO;
        if (order.getAuctionId() != null && auctionDepositClientPort != null) {
            heldDeposit = auctionDepositClientPort.getHeldDepositAmount(order.getAuctionId(), buyerId);
            if (heldDeposit == null || heldDeposit.compareTo(BigDecimal.ZERO) < 0) {
                heldDeposit = BigDecimal.ZERO;
            }
            if (order.getTotalAmount() != null && heldDeposit.compareTo(order.getTotalAmount()) > 0) {
                heldDeposit = order.getTotalAmount();
            }
        }

        log.info("Executing WALLET escrow payment for order {} buyerId {} (total={}, depositOffset={})",
                order.getOrderNumber(), buyerId, order.getTotalAmount(), heldDeposit);

        WalletEscrowResult escrowResult;
        if (heldDeposit.compareTo(BigDecimal.ZERO) > 0) {
            String holdRef = order.getAuctionId() != null ? order.getAuctionId().toString() : null;
            String description = "Thanh toán đơn đấu giá #" + order.getOrderNumber() + " qua Ví NEXUS (đã cấn trừ cọc " + heldDeposit.stripTrailingZeros().toPlainString() + " đ)";
            escrowResult = holdRef != null
                    ? userWalletClientPort.settleAndDebitBuyer(
                            buyerId,
                            order.getTotalAmount(),
                            heldDeposit,
                            order.getOrderNumber(),
                            holdRef,
                            description
                    )
                    : userWalletClientPort.settleAndDebitBuyer(
                            buyerId,
                            order.getTotalAmount(),
                            heldDeposit,
                            order.getOrderNumber(),
                            description
                    );
        } else {
            escrowResult = userWalletClientPort.debitBuyer(
                    buyerId,
                    order.getTotalAmount(),
                    order.getOrderNumber(),
                    "Thanh toán đơn hàng #" + order.getOrderNumber() + " qua Ví NEXUS"
            );
        }

        Instant now = Instant.now();
        order.setStatus(OrderStatus.PAID);
        order.setPaidAt(now);
        order.setUpdatedAt(now);
        Order paidOrder = orderRepository.save(order);

        UUID walletTxId = escrowResult != null ? escrowResult.transactionId() : null;
        String txIdLabel = walletTxId != null ? walletTxId.toString() : paidOrder.getOrderNumber();
        String noteText = heldDeposit.compareTo(BigDecimal.ZERO) > 0
                ? "Thanh toán thành công qua Ví NEXUS (cấn trừ cọc " + heldDeposit.stripTrailingZeros().toPlainString()
                        + " đ + trả thêm " + order.getTotalAmount().subtract(heldDeposit).stripTrailingZeros().toPlainString()
                        + " đ; Mã giao dịch ví: " + txIdLabel + ")"
                : "Thanh toán thành công qua Ví NEXUS (Mã giao dịch ví: " + txIdLabel + ")";

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(paidOrder.getOrderId())
                .oldStatus(OrderStatus.PENDING_PAYMENT.name())
                .newStatus(OrderStatus.PAID.name())
                .changedBy(buyerId)
                .actorRole("BUYER")
                .changedAt(now)
                .note(noteText)
                .build();
        orderStatusHistoryRepository.save(history);

        if (paymentRepository != null) {
            String walletProviderRef = walletTxId != null
                    ? walletTxId.toString()
                    : paidOrder.getOrderNumber();
            String walletCurrency = paidOrder.getCurrency() != null ? paidOrder.getCurrency() : "VND";

            List<Payment> existingPayments = paymentRepository.findAllByOrderId(paidOrder.getOrderId());
            Payment reusablePending = null;
            Payment highestNonSucceeded = null;
            int maxAttempt = 0;

            if (existingPayments != null) {
                for (Payment existing : existingPayments) {
                    if (existing.getAttemptNo() > maxAttempt) {
                        maxAttempt = existing.getAttemptNo();
                    }
                    if (existing.getStatus() == PaymentStatus.PENDING) {
                        if (reusablePending == null) {
                            reusablePending = existing;
                        } else {
                            existing.setStatus(PaymentStatus.CANCELLED);
                            existing.setFailureCode("SUPERSEDED_BY_WALLET_PAYMENT");
                            existing.setFailureReason("Cancelled because order was paid by Nexus Wallet");
                            existing.setUpdatedAt(now);
                            paymentRepository.save(existing);
                        }
                    } else if (existing.getStatus() != PaymentStatus.SUCCEEDED) {
                        if (highestNonSucceeded == null || existing.getAttemptNo() >= highestNonSucceeded.getAttemptNo()) {
                            highestNonSucceeded = existing;
                        }
                    }
                }
            }

            if (reusablePending != null) {
                reusablePending.setProvider("WALLET");
                reusablePending.setMethod("WALLET");
                reusablePending.setAmount(paidOrder.getTotalAmount());
                reusablePending.setCurrency(walletCurrency);
                reusablePending.setStatus(PaymentStatus.SUCCEEDED);
                reusablePending.setProviderRef(walletProviderRef);
                reusablePending.setPaidAt(now);
                reusablePending.setFailureCode(null);
                reusablePending.setFailureReason(null);
                reusablePending.setUpdatedAt(now);
                paymentRepository.save(reusablePending);
            } else if (maxAttempt < 3) {
                int nextAttempt = maxAttempt + 1;
                Payment payment = Payment.builder()
                        .paymentId(UUID.randomUUID())
                        .orderId(paidOrder.getOrderId())
                        .provider("WALLET")
                        .method("WALLET")
                        .amount(paidOrder.getTotalAmount())
                        .currency(walletCurrency)
                        .status(PaymentStatus.SUCCEEDED)
                        .providerRef(walletProviderRef)
                        .idempotencyKey(nextAttempt == 1
                                ? "pay-" + paidOrder.getOrderId() + "-wallet"
                                : "pay-" + paidOrder.getOrderId() + "-wallet-" + nextAttempt)
                        .attemptNo(nextAttempt)
                        .paidAt(now)
                        .createdAt(now)
                        .updatedAt(now)
                        .build();
                paymentRepository.save(payment);
            } else if (highestNonSucceeded != null) {
                highestNonSucceeded.setProvider("WALLET");
                highestNonSucceeded.setMethod("WALLET");
                highestNonSucceeded.setAmount(paidOrder.getTotalAmount());
                highestNonSucceeded.setCurrency(walletCurrency);
                highestNonSucceeded.setStatus(PaymentStatus.SUCCEEDED);
                highestNonSucceeded.setProviderRef(walletProviderRef);
                highestNonSucceeded.setPaidAt(now);
                highestNonSucceeded.setFailureCode(null);
                highestNonSucceeded.setFailureReason(null);
                highestNonSucceeded.setUpdatedAt(now);
                paymentRepository.save(highestNonSucceeded);
            }
        }

        if (fulfillmentClientPort != null) {
            try {
                UUID reservationLookupId = paidOrder.getCheckoutId() != null
                        ? paidOrder.getCheckoutId()
                        : paidOrder.getAuctionId();
                fulfillmentClientPort.commitReservation(reservationLookupId, paidOrder.getOrderId(), paidOrder.getOrderNumber());
            } catch (Exception ex) {
                log.warn("Fulfillment commitReservation safe notice for order {}: {}", paidOrder.getOrderId(), ex.getMessage());
            }
        }

        emitPaidOrderOutbox(
                paidOrder,
                escrowResult.transactionId() != null ? escrowResult.transactionId().toString() : paidOrder.getOrderNumber(),
                heldDeposit
        );
        if (orderStatusEventPublisher != null) {
            orderStatusEventPublisher.publish(paidOrder, OrderStatus.PENDING_PAYMENT, OrderStatus.PAID, "BUYER", "Thanh toán qua Ví NEXUS");
        }
        return paidOrder;
    }

    private void emitPaidOrderOutbox(Order order, String transactionRef, BigDecimal settledDepositAmount) {
        if (outboxEventRepository == null) return;
        try {
            Map<String, Object> payload = new HashMap<>();
            payload.put("orderId", order.getOrderId());
            payload.put("orderNumber", order.getOrderNumber());
            payload.put("userId", order.getUserId());
            payload.put("buyerId", order.getUserId());
            if (order.getCheckoutId() != null) {
                payload.put("checkoutId", order.getCheckoutId());
            }
            if (order.getSource() != null) {
                payload.put("source", order.getSource());
            }
            if (order.getAuctionId() != null) {
                payload.put("auctionId", order.getAuctionId());
            }
            payload.put("totalAmount", order.getTotalAmount());
            payload.put("provider", "WALLET");
            payload.put("transactionNo", transactionRef);
            payload.put("paidAt", order.getPaidAt() != null ? order.getPaidAt().toString() : Instant.now().toString());
            if (settledDepositAmount != null && settledDepositAmount.compareTo(BigDecimal.ZERO) > 0) {
                payload.put("depositSettled", true);
                payload.put("depositSettledAmount", settledDepositAmount);
            }

            OutboxEvent outboxEvent = OutboxEvent.builder()
                    .id(UUID.randomUUID())
                    .eventType("order.paid.v1")
                    .aggregateType("ORDER")
                    .aggregateId(order.getOrderId())
                    .payload(objectMapper.writeValueAsString(payload))
                    .createdAt(Instant.now())
                    .build();
            outboxEventRepository.save(outboxEvent);
        } catch (Exception e) {
            log.warn("Failed to record order.paid.v1 outbox event for order {}: {}", order.getOrderId(), e.getMessage());
        }
    }

    @Transactional
    public RefundOrderResponse requestOrderRefund(UUID requestingBuyerId, String orderId, RequestOrderRefundRequest request) {
        Order order = findOrderByIdentifier(orderId);

        if (requestingBuyerId != null && !requestingBuyerId.equals(order.getUserId())) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to request refund for this order");
        }

        OrderStatus status = order.getStatus();
        if (status == OrderStatus.CANCELLED || status == OrderStatus.REFUNDED || status == OrderStatus.PENDING_PAYMENT) {
            throw new BusinessException(CommerceErrorCode.ORDER_NOT_ELIGIBLE_FOR_REFUND,
                    "Đơn hàng ở trạng thái " + (status != null ? status.getLabelVi() : "không hợp lệ") + " không thể yêu cầu hoàn tiền");
        }

        if (disputeRepository != null) {
            Optional<DisputeJpaEntity> existingDispute = disputeRepository.findByOrderId(order.getOrderId());
            if (existingDispute.isPresent()) {
                DisputeJpaEntity d = existingDispute.get();
                return RefundOrderResponse.builder()
                        .ticketId(d.getDisputeCode())
                        .orderId(order.getOrderId())
                        .orderNumber(order.getOrderNumber())
                        .status(d.getStatus())
                        .reason(d.getReasonTitle())
                        .description(d.getReasonDesc())
                        .refundMethod(request != null && request.refundMethod() != null ? request.refundMethod() : "NEXUS_ESCROW_WALLET")
                        .requestedAt(d.getCreatedAt())
                        .message("Yêu cầu hoàn tiền đã tồn tại và đang được xem xét")
                        .build();
            }
        }

        String disputeCode = "DSP-" + (UUID.randomUUID().toString().substring(0, 8).toUpperCase());

        OrderReceiverDto receiver = parseReceiver(order.getShippingAddress());
        String buyerName = (receiver != null && receiver.fullName() != null && !receiver.fullName().isBlank())
                ? receiver.fullName()
                : "Verified Buyer";

        String sellerId = "SLR-UNKNOWN";
        String itemTitle = "Đơn hàng " + order.getOrderNumber();
        if (order.getItems() != null && !order.getItems().isEmpty()) {
            OrderItem first = order.getItems().get(0);
            if (first.getSellerId() != null) {
                sellerId = first.getSellerId().toString();
            }
            if (first.getProductName() != null && !first.getProductName().isBlank()) {
                itemTitle = first.getProductName();
            }
        }

        String reasonTitle = (request != null && request.reason() != null && !request.reason().isBlank())
                ? request.reason().trim()
                : "Yêu cầu đổi trả / hoàn tiền trong 7 ngày";

        String reasonDesc = (request != null && request.description() != null)
                ? request.description().trim()
                : "";

        Instant now = Instant.now();

        if (disputeRepository != null) {
            DisputeJpaEntity dispute = DisputeJpaEntity.builder()
                    .disputeCode(disputeCode)
                    .orderId(order.getOrderId())
                    .buyerId(order.getUserId().toString())
                    .buyerName(buyerName)
                    .buyerTrustScore(95)
                    .sellerId(sellerId)
                    .sellerName("Verified Seller")
                    .sellerTrustScore(90)
                    .itemTitle(itemTitle)
                    .escrowAmount(order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO)
                    .escrowState("locked")
                    .priority("high")
                    .disputeType("refund_request")
                    .typeBadge("REFUND REQUEST")
                    .status("OPEN")
                    .reasonTitle(reasonTitle)
                    .reasonDesc(reasonDesc)
                    .createdAt(now)
                    .updatedAt(now)
                    .build();
            disputeRepository.save(dispute);
        }

        order.setStatusLockedByAdmin(true);
        order.setUpdatedAt(now);
        orderRepository.save(order);

        OrderStatusHistory history = OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(order.getOrderId())
                .oldStatus(order.getStatus().name())
                .newStatus(order.getStatus().name())
                .changedBy(requestingBuyerId)
                .actorRole("BUYER")
                .changedAt(now)
                .note("Yêu cầu hoàn tiền & tạo hồ sơ tranh chấp #" + disputeCode + ": " + reasonTitle)
                .build();
        orderStatusHistoryRepository.save(history);

        log.info("Created dispute [{}] for order [{}] by buyer [{}]", disputeCode, order.getOrderNumber(), requestingBuyerId);

        return RefundOrderResponse.builder()
                .ticketId(disputeCode)
                .orderId(order.getOrderId())
                .orderNumber(order.getOrderNumber())
                .status("OPEN")
                .reason(reasonTitle)
                .description(reasonDesc)
                .refundMethod(request != null && request.refundMethod() != null ? request.refundMethod() : "NEXUS_ESCROW_WALLET")
                .requestedAt(now)
                .message("Yêu cầu đổi trả & hoàn tiền đã được tiếp nhận thành công. Bộ phận bảo chứng NEXUS sẽ phản hồi trong 24h làm việc.")
                .build();
    }

    public void disburseOrderToSeller(Order order) {
        if (order == null || order.getOrderId() == null) {
            return;
        }
        if (userWalletClientPort == null) {
            log.warn("userWalletClientPort not available, skipping seller escrow disbursement for order {}", order.getOrderId());
            return;
        }

        Map<UUID, BigDecimal> sellerAmounts = new HashMap<>();
        if (order.getItems() != null && !order.getItems().isEmpty()) {
            for (OrderItem item : order.getItems()) {
                if (item.getSellerId() != null) {
                    BigDecimal itemAmt = item.getSubtotal() != null ? item.getSubtotal() : BigDecimal.ZERO;
                    sellerAmounts.merge(item.getSellerId(), itemAmt, BigDecimal::add);
                }
            }
        }

        if (sellerAmounts.size() == 1) {
            UUID singleSellerId = sellerAmounts.keySet().iterator().next();
            BigDecimal sellerGross = sellerAmounts.get(singleSellerId);
            BigDecimal base = (sellerGross != null && sellerGross.compareTo(BigDecimal.ZERO) > 0)
                    ? sellerGross
                    : (order.getSubtotal() != null && order.getSubtotal().compareTo(BigDecimal.ZERO) > 0
                        ? order.getSubtotal()
                        : (order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO));
            BigDecimal discount = order.getDiscountAmount() != null ? order.getDiscountAmount() : BigDecimal.ZERO;
            BigDecimal totalDisburse = base.subtract(discount).max(BigDecimal.ZERO);
            if (totalDisburse.compareTo(BigDecimal.ZERO) > 0) {
                String referenceId = order.getOrderNumber() + ":" + singleSellerId;
                String description = "Giải ngân ký quỹ tiền bán hàng cho đơn #" + order.getOrderNumber();
                try {
                    userWalletClientPort.creditSeller(
                            singleSellerId,
                            totalDisburse,
                            referenceId,
                            description
                    );
                    log.info("Disbursed total {} VND to seller {} for order {}", totalDisburse, singleSellerId, order.getOrderNumber());
                } catch (Exception ex) {
                    log.error("Failed to disburse escrow to seller {} for order {}: {}", singleSellerId, order.getOrderNumber(), ex.getMessage());
                    emitSellerDisbursementRetryOutbox(order, singleSellerId, totalDisburse, referenceId, description);
                }
            }
        } else if (!sellerAmounts.isEmpty()) {
            BigDecimal allSellersGross = sellerAmounts.values().stream()
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal orderDiscount = order.getDiscountAmount() != null ? order.getDiscountAmount() : BigDecimal.ZERO;
            for (Map.Entry<UUID, BigDecimal> entry : sellerAmounts.entrySet()) {
                UUID sId = entry.getKey();
                BigDecimal amt = entry.getValue();
                if (amt.compareTo(BigDecimal.ZERO) > 0 && orderDiscount.compareTo(BigDecimal.ZERO) > 0 && allSellersGross.compareTo(BigDecimal.ZERO) > 0) {
                    BigDecimal proportionalDiscount = orderDiscount.multiply(amt)
                            .divide(allSellersGross, 0, RoundingMode.HALF_UP);
                    amt = amt.subtract(proportionalDiscount).max(BigDecimal.ZERO);
                }
                if (amt.compareTo(BigDecimal.ZERO) > 0) {
                    String referenceId = order.getOrderNumber() + ":" + sId;
                    String description = "Giải ngân ký quỹ tiền bán hàng cho đơn #" + order.getOrderNumber();
                    try {
                        userWalletClientPort.creditSeller(
                                sId,
                                amt,
                                referenceId,
                                description
                        );
                        log.info("Disbursed {} VND to multi-item seller {} for order {}", amt, sId, order.getOrderNumber());
                    } catch (Exception ex) {
                        log.error("Failed to disburse escrow to seller {} for order {}: {}", sId, order.getOrderNumber(), ex.getMessage());
                        emitSellerDisbursementRetryOutbox(order, sId, amt, referenceId, description);
                    }
                }
            }
        } else {
            log.warn("No seller found in items of order {} for escrow disbursement", order.getOrderId());
        }

        if (disputeRepository != null) {
            disputeRepository.findByOrderId(order.getOrderId()).ifPresent(d -> {
                if (!"RESOLVED".equalsIgnoreCase(d.getStatus())) {
                    d.setStatus("RESOLVED");
                    d.setEscrowState("released");
                    d.setResolutionType("release_seller");
                    d.setResolvedAt(Instant.now());
                    disputeRepository.save(d);
                    log.info("Updated dispute {} to RESOLVED/released for delivered order {}", d.getDisputeCode(), order.getOrderNumber());
                }
            });
        }
    }

    private void emitSellerDisbursementRetryOutbox(
            Order order,
            UUID sellerId,
            BigDecimal amount,
            String referenceId,
            String description
    ) {
        if (outboxEventRepository == null || objectMapper == null) {
            return;
        }
        try {
            Map<String, Object> payload = new HashMap<>();
            payload.put("orderId", order.getOrderId());
            payload.put("orderNumber", order.getOrderNumber());
            payload.put("sellerId", sellerId);
            payload.put("amount", amount);
            payload.put("referenceId", referenceId);
            payload.put("description", description);

            outboxEventRepository.save(OutboxEvent.builder()
                    .id(UUID.randomUUID())
                    .eventType("seller.disbursement.retry.v1")
                    .aggregateType("ORDER")
                    .aggregateId(order.getOrderId())
                    .payload(objectMapper.writeValueAsString(payload))
                    .createdAt(Instant.now())
                    .build());
            log.info("Queued seller.disbursement.retry.v1 outbox event for order {} seller {} amount {}",
                    order.getOrderNumber(), sellerId, amount);
        } catch (Exception ex) {
            log.error("Failed to queue seller.disbursement.retry.v1 outbox event for order {} seller {}: {}",
                    order.getOrderNumber(), sellerId, ex.getMessage());
        }
    }

    public void refundOrderToBuyer(Order order, String reason) {
        if (order == null || order.getUserId() == null) {
            return;
        }
        if (userWalletClientPort == null) {
            log.warn("userWalletClientPort not available, skipping buyer escrow refund for order {}", order.getOrderId());
            return;
        }

        BigDecimal refundAmt = order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO;
        if (refundAmt.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        try {
            userWalletClientPort.refundBuyer(
                    order.getUserId(),
                    refundAmt,
                    order.getOrderNumber(),
                    reason != null && !reason.isBlank() ? reason : ("Hoàn tiền đơn hàng #" + order.getOrderNumber())
            );
            log.info("Refunded {} VND to buyer {} for order {}", refundAmt, order.getUserId(), order.getOrderNumber());
        } catch (Exception ex) {
            log.error("Failed to refund buyer {} for order {}: {}", order.getUserId(), order.getOrderNumber(), ex.getMessage());
            throw new BusinessException(CommerceErrorCode.WALLET_ESCROW_FAILED, "Lỗi hoàn tiền vào ví người mua: " + ex.getMessage());
        }

        if (disputeRepository != null) {
            disputeRepository.findByOrderId(order.getOrderId()).ifPresent(d -> {
                if (!"RESOLVED".equalsIgnoreCase(d.getStatus())) {
                    d.setStatus("RESOLVED");
                    d.setEscrowState("refunded");
                    d.setResolutionType("refund_buyer");
                    d.setResolvedAt(Instant.now());
                    disputeRepository.save(d);
                    log.info("Updated dispute {} to RESOLVED/refunded for order {}", d.getDisputeCode(), order.getOrderNumber());
                }
            });
        }

        if (outboxEventRepository != null && objectMapper != null) {
            try {
                Map<String, Object> payload = new HashMap<>();
                payload.put("orderId", order.getOrderId());
                payload.put("orderNumber", order.getOrderNumber());
                payload.put("userId", order.getUserId());
                payload.put("buyerId", order.getUserId());
                payload.put("amount", refundAmt);
                payload.put("refundAmount", refundAmt);
                payload.put("reason", reason != null && !reason.isBlank()
                        ? reason
                        : ("Hoàn tiền đơn hàng #" + order.getOrderNumber()));
                payload.put("completedAt", Instant.now().toString());

                outboxEventRepository.save(OutboxEvent.builder()
                        .id(UUID.randomUUID())
                        .eventType("order.refunded.v1")
                        .aggregateType("ORDER")
                        .aggregateId(order.getOrderId())
                        .payload(objectMapper.writeValueAsString(payload))
                        .createdAt(Instant.now())
                        .build());
            } catch (Exception ex) {
                log.warn("Failed to record order.refunded.v1 outbox event for order {}: {}", order.getOrderId(), ex.getMessage());
            }
        }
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
