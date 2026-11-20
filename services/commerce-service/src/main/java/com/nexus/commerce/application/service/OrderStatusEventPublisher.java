package com.nexus.commerce.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.domain.model.Order;
import com.nexus.commerce.domain.model.OrderItem;
import com.nexus.commerce.domain.model.OrderStatus;
import com.nexus.commerce.domain.model.OutboxEvent;
import com.nexus.commerce.domain.repository.OrderItemRepository;
import com.nexus.commerce.domain.repository.OutboxEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Publishes lightweight {@code order.status_changed.v1} outbox events whenever an order transitions status,
 * enabling live realtime UI synchronization across Buyer, Seller, and Admin views via WebSocket.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OrderStatusEventPublisher {

    public static final String EVENT_TYPE = "order.status_changed.v1";

    private final OutboxEventRepository outboxEventRepository;
    private final ObjectMapper objectMapper;

    @Autowired(required = false)
    private OrderItemRepository orderItemRepository;

    public void publish(Order order, OrderStatus oldStatus, OrderStatus newStatus, String actorRole, String note) {
        publish(order, oldStatus, newStatus, actorRole, note, false);
    }

    public void publish(Order order, OrderStatus oldStatus, OrderStatus newStatus, String actorRole, String note, boolean forcePublish) {
        if (order == null || order.getOrderId() == null || newStatus == null) {
            return;
        }
        if (!forcePublish && oldStatus == newStatus) {
            return;
        }
        if (outboxEventRepository == null) {
            return;
        }

        try {
            List<OrderItem> items = order.getItems();
            if ((items == null || items.isEmpty()) && orderItemRepository != null) {
                items = orderItemRepository.findByOrderId(order.getOrderId());
            }

            List<String> sellerIds = items != null
                    ? items.stream()
                    .map(OrderItem::getSellerId)
                    .filter(Objects::nonNull)
                    .map(UUID::toString)
                    .distinct()
                    .toList()
                    : List.of();

            Instant now = Instant.now();
            Map<String, Object> payload = new HashMap<>();
            payload.put("orderId", order.getOrderId());
            payload.put("orderNumber", order.getOrderNumber());
            payload.put("buyerId", order.getUserId());
            payload.put("sellerIds", sellerIds);
            payload.put("oldStatus", oldStatus != null ? oldStatus.name() : null);
            payload.put("newStatus", newStatus.name());
            payload.put("statusLabel", newStatus.getLabelVi());
            payload.put("trackingNumber", order.getTrackingNumber());
            payload.put("statusLockedByAdmin", order.isStatusLockedByAdmin());
            payload.put("version", order.getVersion());
            payload.put("actorRole", actorRole != null ? actorRole : "SYSTEM");
            if (note != null && !note.isBlank()) {
                payload.put("note", note);
            }
            payload.put("changedAt", now.toString());

            OutboxEvent event = OutboxEvent.builder()
                    .id(UUID.randomUUID())
                    .eventType(EVENT_TYPE)
                    .aggregateType("ORDER")
                    .aggregateId(order.getOrderId())
                    .payload(objectMapper.writeValueAsString(payload))
                    .createdAt(now)
                    .build();

            outboxEventRepository.save(event);
            log.debug("Queued {} outbox event for order [{}] ({} -> {})",
                    EVENT_TYPE, order.getOrderNumber(), oldStatus, newStatus);
        } catch (Exception ex) {
            log.warn("Failed to queue {} outbox event for order [{}]: {}",
                    EVENT_TYPE, order.getOrderId(), ex.getMessage());
        }
    }
}
