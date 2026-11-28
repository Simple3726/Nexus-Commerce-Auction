package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.repository.OrderRepository;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.domain.repository.PaymentRepository;
import com.nexus.common.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Order <-> carrier shipment orchestration (GHN via fulfillment-service):
 * seller creates waybill / prints label / cancels, buyer & seller track, and fulfillment pushes status updates back.
 */
@Service
@Slf4j
public class ShipmentApplicationService {

    private static final UUID SYSTEM_USER = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final Set<OrderStatus> SHIPPABLE = Set.of(OrderStatus.PAID, OrderStatus.CONFIRMED, OrderStatus.PROCESSING);
    /** Progress rank; carrier callbacks may only move an order forward. */
    private static final Map<OrderStatus, Integer> RANK = Map.of(
            OrderStatus.PAID, 1, OrderStatus.CONFIRMED, 2, OrderStatus.PROCESSING, 3,
            OrderStatus.SHIPPED, 4, OrderStatus.DELIVERED, 5);

    private final OrderRepository orderRepository;
    private final OrderStatusHistoryRepository orderStatusHistoryRepository;
    private final FulfillmentClientPort fulfillmentClientPort;
    private final ObjectMapper objectMapper;
    private final CatalogClientPort catalogClientPort;

    @Autowired(required = false)
    private PaymentRepository paymentRepository;

    @Autowired(required = false)
    private OrderStatusEventPublisher orderStatusEventPublisher;

    @Autowired(required = false)
    private OrderApplicationService orderApplicationService;

    public void setOrderApplicationService(OrderApplicationService orderApplicationService) {
        this.orderApplicationService = orderApplicationService;
    }

    public void setPaymentRepository(PaymentRepository paymentRepository) {
        this.paymentRepository = paymentRepository;
    }

    public ShipmentApplicationService(OrderRepository orderRepository,
                                      OrderStatusHistoryRepository orderStatusHistoryRepository,
                                      FulfillmentClientPort fulfillmentClientPort,
                                      ObjectMapper objectMapper) {
        this(orderRepository, orderStatusHistoryRepository, fulfillmentClientPort, objectMapper, null);
    }

    @Autowired
    public ShipmentApplicationService(OrderRepository orderRepository,
                                      OrderStatusHistoryRepository orderStatusHistoryRepository,
                                      FulfillmentClientPort fulfillmentClientPort,
                                      ObjectMapper objectMapper,
                                      @Autowired(required = false) CatalogClientPort catalogClientPort) {
        this.orderRepository = orderRepository;
        this.orderStatusHistoryRepository = orderStatusHistoryRepository;
        this.fulfillmentClientPort = fulfillmentClientPort;
        this.objectMapper = objectMapper;
        this.catalogClientPort = catalogClientPort;
    }

    // ------------------------------------------------------------ seller actions

    /** Not transactional on purpose: fulfillment calls back into commerce while creating, so we must not hold a stale Order. */
    public Map<String, Object> createShipment(UUID sellerId, String orderId) {
        Order order = requireOwnedBySeller(sellerId, orderId);
        boolean isCod = isCodOrder(order);
        boolean canShipCodPending = order.getStatus() == OrderStatus.PENDING_PAYMENT && isCod;
        if (!SHIPPABLE.contains(order.getStatus()) && !canShipCodPending) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Order must be paid before creating a shipment (current status: " + order.getStatus() + ")");
        }
        ShippingAddressDto addr = parseAddress(order.getShippingAddress());

        List<Map<String, Object>> items = new ArrayList<>();
        boolean itemsUpdated = false;
        if (order.getItems() != null) {
            for (OrderItem it : order.getItems()) {
                String resolvedName = it.getProductName();
                if (isPlaceholderTitle(resolvedName) && catalogClientPort != null && it.getProductId() != null) {
                    try {
                        var variant = catalogClientPort.getVariantDetailsById(it.getProductId(), it.getSkuId());
                        if (variant.isPresent() && variant.get().productName() != null && !variant.get().productName().isBlank()) {
                            resolvedName = variant.get().productName();
                            it.setProductName(resolvedName);
                            itemsUpdated = true;
                        }
                    } catch (Exception ex) {
                        log.debug("Could not resolve real product name for item {}: {}", it.getProductId(), ex.getMessage());
                    }
                }
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("productId", it.getProductId());
                m.put("skuId", it.getSkuId());
                m.put("name", resolvedName != null && !resolvedName.isBlank() ? resolvedName : "San pham");
                m.put("code", it.getSkuCode());
                m.put("quantity", it.getQuantity());
                m.put("price", it.getUnitPrice());
                items.add(m);
            }
        }
        if (itemsUpdated) {
            try {
                orderRepository.save(order);
            } catch (Exception ex) {
                log.warn("Could not save enriched item titles to order {}: {}", order.getOrderId(), ex.getMessage());
            }
        }
        Map<String, Object> receiver = new LinkedHashMap<>();
        receiver.put("fullName", addr.fullName());
        receiver.put("phone", addr.phone());
        receiver.put("street", addr.street());
        receiver.put("ward", addr.ward());
        receiver.put("city", addr.city());
        receiver.put("country", addr.country());

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("orderId", order.getOrderId());
        payload.put("orderNumber", order.getOrderNumber());
        payload.put("warehouseId", "WH_001");
        payload.put("receiver", receiver);
        payload.put("items", items);
        payload.put("serviceTypeCode", order.getCarrierServiceCode());
        payload.put("insuranceValue", order.getSubtotal());
        if (isCod && order.getStatus() != OrderStatus.PAID && order.getPaidAt() == null) {
            BigDecimal codTotalAmount;
            if (order.getTotalAmount() != null) {
                codTotalAmount = order.getTotalAmount().max(BigDecimal.ZERO);
            } else {
                BigDecimal subtotal = order.getSubtotal() != null ? order.getSubtotal() : BigDecimal.ZERO;
                BigDecimal tax = order.getTaxAmount() != null ? order.getTaxAmount() : BigDecimal.ZERO;
                BigDecimal shippingFee = order.getShippingFee() != null ? order.getShippingFee() : BigDecimal.ZERO;
                BigDecimal discount = order.getDiscountAmount() != null ? order.getDiscountAmount() : BigDecimal.ZERO;
                codTotalAmount = subtotal.add(tax).add(shippingFee).subtract(discount).max(BigDecimal.ZERO);
            }
            payload.put("codAmount", codTotalAmount);
        }
        payload.put("note", "Nexus order " + order.getOrderNumber());

        Map<String, Object> shipment = fulfillmentClientPort.createShipment(payload);
        String trackingNumber = shipment.get("trackingNumber") != null ? shipment.get("trackingNumber").toString() : null;
        String carrierCode = shipment.get("carrierCode") != null ? shipment.get("carrierCode").toString() : "GHN";
        // fulfillment also notifies via callback; re-apply on a fresh entity with trackingNumber so DB + WS event always have it
        applyShipmentCallback(
                order.getOrderId(),
                OrderStatus.PROCESSING.name(),
                trackingNumber,
                carrierCode,
                "GHN waybill " + trackingNumber
        );
        return shipment;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSellerShipment(UUID sellerId, String orderId) {
        Order order = requireOwnedBySeller(sellerId, orderId);
        return fulfillmentClientPort.getShipmentByOrder(order.getOrderId());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getLabel(UUID sellerId, String orderId, String size) {
        Order order = requireOwnedBySeller(sellerId, orderId);
        return fulfillmentClientPort.getShipmentLabel(order.getOrderId(), size);
    }

    /**
     * Seller cancels the carrier waybill (only possible before pickup, enforced by fulfillment/GHN).
     * Like major marketplaces, the order itself is NOT cancelled: it goes back to CONFIRMED
     * ("confirmed - waiting for a waybill"), the waybill code is cleared and the seller can arrange shipment again.
     */
    @Transactional
    public Map<String, Object> cancelShipment(UUID sellerId, String orderId, String reason) {
        String cleanReason = reason == null ? "" : reason.trim();
        if (cleanReason.isEmpty()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Cancel reason is required");
        }
        if (cleanReason.length() > 500) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Cancel reason must be at most 500 characters");
        }
        Order order = requireOwnedBySeller(sellerId, orderId);
        String oldTracking = order.getTrackingNumber();
        Map<String, Object> result = fulfillmentClientPort.cancelShipment(order.getOrderId(), cleanReason);

        Order fresh = orderRepository.findById(order.getOrderId()).orElse(order);
        OrderStatus old = fresh.getStatus();
        String note = "Seller cancelled GHN waybill" + (oldTracking == null ? "" : " " + oldTracking) + ": " + cleanReason;
        fresh.setTrackingNumber(null);
        fresh.setCarrierCode(null);
        boolean revertStatus = !fresh.isStatusLockedByAdmin() && old == OrderStatus.PROCESSING;
        if (revertStatus) {
            fresh.setStatus(OrderStatus.CONFIRMED);
        }
        fresh.setUpdatedAt(Instant.now());
        Order saved = orderRepository.save(fresh);
        if (revertStatus) {
            orderStatusHistoryRepository.save(OrderStatusHistory.builder()
                    .historyId(UUID.randomUUID())
                    .orderId(saved.getOrderId())
                    .oldStatus(old.name())
                    .newStatus(OrderStatus.CONFIRMED.name())
                    .changedBy(sellerId)
                    .actorRole("SELLER")
                    .changedAt(Instant.now())
                    .note(note)
                    .build());
        }
        if (orderStatusEventPublisher != null) {
            orderStatusEventPublisher.publish(saved, old, saved.getStatus(), "SELLER", note);
        }
        return result;
    }

    // ------------------------------------------------------------ buyer tracking

    @Transactional(readOnly = true)
    public Map<String, Object> getBuyerTracking(UUID buyerId, String orderId) {
        Order order = findOrder(orderId);
        if (buyerId == null || !buyerId.equals(order.getUserId())) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to view this order");
        }
        return fulfillmentClientPort.getShipmentByOrder(order.getOrderId());
    }

    // ------------------------------------------------------------ callback from fulfillment

    @Transactional
    public void applyShipmentCallback(UUID orderId, String orderStatus, String note) {
        applyShipmentCallback(orderId, orderStatus, null, null, note);
    }

    @Transactional
    public void applyShipmentCallback(UUID orderId, String orderStatus, String trackingNumber, String carrierCode, String note) {
        if (orderStatus == null || orderStatus.isBlank()) {
            return; // shipment-only event (failed delivery, returning, ...) -> no order status change
        }
        OrderStatus target;
        try {
            target = OrderStatus.valueOf(orderStatus.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Invalid order status: " + orderStatus);
        }
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order not found: " + orderId));
        boolean trackingUpdated = false;
        if (trackingNumber != null && !trackingNumber.isBlank()) {
            String trimmedTracking = trackingNumber.trim();
            if (!trimmedTracking.equals(order.getTrackingNumber())) {
                order.setTrackingNumber(trimmedTracking);
                trackingUpdated = true;
            }
            if (carrierCode != null && !carrierCode.isBlank()) {
                order.setCarrierCode(carrierCode.trim());
            } else if (order.getCarrierCode() == null || order.getCarrierCode().isBlank()) {
                order.setCarrierCode("GHN");
            }
        }
        boolean transitioned = applyProgress(order, target, note, SYSTEM_USER);
        if (!transitioned && trackingUpdated) {
            order.setUpdatedAt(Instant.now());
            Order saved = orderRepository.save(order);
            if (orderStatusEventPublisher != null) {
                orderStatusEventPublisher.publish(saved, saved.getStatus(), saved.getStatus(), "CARRIER", note, true);
            }
        }
    }

    /** Moves the order forward only; never touches cancelled / refunded / pending-payment orders. */
    private boolean applyProgress(Order order, OrderStatus target, String note, UUID changedBy) {
        if (order.isStatusLockedByAdmin()) {
            log.info("Order {} status is locked by admin (currently {}). Skipping automatic status change to {}.",
                    order.getOrderId(), order.getStatus(), target);
            return false;
        }
        Integer cur = RANK.get(order.getStatus());
        Integer next = RANK.get(target);
        boolean allowCodPendingToProcessing =
                cur == null
                        && order.getStatus() == OrderStatus.PENDING_PAYMENT
                        && target == OrderStatus.PROCESSING
                        && isCodOrder(order);
        if (!allowCodPendingToProcessing && (cur == null || next == null || next <= cur)) {
            log.debug("Ignoring shipment progress {} -> {} for order {}", order.getStatus(), target, order.getOrderId());
            return false;
        }
        OrderStatus old = order.getStatus();
        order.setStatus(target);
        order.setUpdatedAt(Instant.now());
        if (target == OrderStatus.DELIVERED) {
            order.setCompletedAt(Instant.now());
        }
        Order saved = orderRepository.save(order);
        orderStatusHistoryRepository.save(OrderStatusHistory.builder()
                .historyId(UUID.randomUUID())
                .orderId(saved.getOrderId())
                .oldStatus(old.name())
                .newStatus(target.name())
                .changedBy(changedBy)
                .actorRole("CARRIER")
                .changedAt(Instant.now())
                .note(note)
                .build());

        if (orderStatusEventPublisher != null) {
            orderStatusEventPublisher.publish(saved, old, target, "CARRIER", note);
        }

        if (target == OrderStatus.DELIVERED && old != OrderStatus.DELIVERED && orderApplicationService != null) {
            try {
                orderApplicationService.disburseOrderToSeller(saved);
            } catch (Exception ex) {
                log.warn("Failed to automatically disburse funds to seller for delivered order {}: {}", saved.getOrderId(), ex.getMessage());
            }
        }
        return true;
    }

    // ------------------------------------------------------------ helpers

    private boolean isCodOrder(Order order) {
        if (order == null || order.getOrderId() == null || paymentRepository == null) {
            return false;
        }
        return paymentRepository.findLatestByOrderId(order.getOrderId())
                .map(p -> "COD".equalsIgnoreCase(p.getMethod()) || "COD".equalsIgnoreCase(p.getProvider()))
                .orElse(true);
    }

    private Order requireOwnedBySeller(UUID sellerId, String orderId) {
        if (sellerId == null) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN, "Seller ID is required");
        }
        Order order = findOrder(orderId);
        boolean owns = order.getItems() != null && order.getItems().stream()
                .anyMatch(i -> sellerId.equals(i.getSellerId()));
        if (!owns) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                    "You do not have permission to manage shipment of this order");
        }
        return order;
    }

    private Order findOrder(String orderId) {
        if (orderId == null || orderId.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order ID is required");
        }
        try {
            UUID id = UUID.fromString(orderId.trim());
            return orderRepository.findById(id)
                    .or(() -> orderRepository.findByOrderNumber(orderId.trim()))
                    .orElseThrow(() -> new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order not found: " + orderId));
        } catch (IllegalArgumentException e) {
            return orderRepository.findByOrderNumber(orderId.trim())
                    .orElseThrow(() -> new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Order not found: " + orderId));
        }
    }

    private ShippingAddressDto parseAddress(String json) {
        if (json == null || json.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                    "Order requires a complete shipping address before creating a shipment");
        }
        try {
            JsonNode n = objectMapper.readTree(json);
            ShippingAddressDto dto = new ShippingAddressDto(
                    textOrNull(n, "fullName", "recipientName"),
                    textOrNull(n, "phone", "phoneNumber"),
                    textOrNull(n, "street", "address", "streetAddress"),
                    textOrNull(n, "ward"),
                    textOrNull(n, "district"),
                    textOrNull(n, "city", "province"),
                    textOrNull(n, "country"));
            if (isBlank(dto.fullName()) || isBlank(dto.phone())
                    || isBlank(dto.street()) || isBlank(dto.city())) {
                throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                        "Order requires a complete shipping address before creating a shipment");
            }
            return dto;
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception e) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Order has no valid structured shipping address");
        }
    }

    private static String textOrNull(JsonNode node, String... keys) {
        for (String key : keys) {
            JsonNode child = node.path(key);
            if (!child.isMissingNode() && !child.isNull()) {
                String text = child.asText(null);
                if (text != null && !text.isBlank()) {
                    return text.trim();
                }
            }
        }
        return null;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private boolean isPlaceholderTitle(String name) {
        if (name == null || name.isBlank()) return true;
        String s = name.trim();
        return s.startsWith("Product - ") || s.startsWith("Product ") || s.equalsIgnoreCase("San pham") || s.matches("^[0-9a-fA-F-]{36}$");
    }
}
