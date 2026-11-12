package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.InternalEventRequest;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class InventoryService {

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    /**
     * Create an inventory reservation for checkout / order.
     * Checks available stock, locks rows, increments quantity_reserved, and writes inventory_reservation.
     */
    @Transactional
    public Map<String, Object> createReservation(Map<String, Object> request) {
        if (request == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "Reservation request body is required");
        }

        String referenceType = request.getOrDefault("referenceType", "CHECKOUT").toString();
        Object refIdObj = request.get("referenceId");
        if (refIdObj == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "referenceId is required");
        }
        UUID referenceId = UUID.fromString(refIdObj.toString());

        String idempotencyKey = request.containsKey("idempotencyKey") && request.get("idempotencyKey") != null
                ? request.get("idempotencyKey").toString()
                : UUID.randomUUID().toString();

        int ttlMinutes = request.containsKey("ttlMinutes") && request.get("ttlMinutes") != null
                ? ((Number) request.get("ttlMinutes")).intValue()
                : 15;

        // Idempotency check: if reservation with this idempotency key or active ref exists
        List<Map<String, Object>> existingList = jdbcTemplate.queryForList(
                "SELECT reservation_id, status FROM inventory_reservation WHERE idempotency_key = ? OR (reference_id = ? AND status = 'ACTIVE') LIMIT 1",
                idempotencyKey, referenceId
        );
        if (!existingList.isEmpty()) {
            Map<String, Object> existing = existingList.get(0);
            log.info("Idempotent hit: Returning existing reservation [{}] with status [{}]",
                    existing.get("reservation_id"), existing.get("status"));
            return Map.of(
                    "reservationId", existing.get("reservation_id").toString(),
                    "status", existing.get("status").toString()
            );
        }

        Object itemsObj = request.get("items");
        List<Map<String, Object>> items = parseItems(itemsObj);
        if (items.isEmpty()) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "Items list cannot be empty");
        }

        UUID primaryReservationId = UUID.randomUUID();

        for (Map<String, Object> item : items) {
            UUID skuId = UUID.fromString(item.get("skuId").toString());
            int quantity = ((Number) item.get("quantity")).intValue();
            if (quantity <= 0) {
                throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "Quantity must be greater than 0");
            }

            // Find warehouse with sufficient available inventory
            List<Map<String, Object>> invRows = jdbcTemplate.queryForList(
                    """
                    SELECT warehouse_id, quantity_on_hand, quantity_reserved, quantity_unavailable,
                           (quantity_on_hand - quantity_reserved - quantity_unavailable) AS qty_available
                    FROM inventory
                    WHERE sku_id = ?
                    ORDER BY (quantity_on_hand - quantity_reserved - quantity_unavailable) DESC
                    FOR UPDATE
                    """,
                    skuId
            );

            if (invRows.isEmpty()) {
                log.warn("SKU [{}] not found in inventory table", skuId);
                throw new BusinessException(FulfillmentErrorCode.INSUFFICIENT_STOCK,
                        "SKU " + skuId + " is not registered in inventory");
            }

            Map<String, Object> bestWarehouse = null;
            for (Map<String, Object> row : invRows) {
                int available = ((Number) row.get("qty_available")).intValue();
                if (available >= quantity) {
                    bestWarehouse = row;
                    break;
                }
            }

            if (bestWarehouse == null) {
                int maxAvailable = ((Number) invRows.get(0).get("qty_available")).intValue();
                log.warn("Insufficient stock for SKU [{}]: requested={}, available={}", skuId, quantity, maxAvailable);
                throw new BusinessException(FulfillmentErrorCode.INSUFFICIENT_STOCK,
                        "One or more items in your order are out of stock (SKU: " + skuId + ")");
            }

            UUID warehouseId = (UUID) bestWarehouse.get("warehouse_id");

            // Update quantity_reserved
            jdbcTemplate.update(
                    """
                    UPDATE inventory
                    SET quantity_reserved = quantity_reserved + ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE sku_id = ? AND warehouse_id = ?
                    """,
                    quantity, skuId, warehouseId
            );

            UUID rowReservationId = items.size() == 1 ? primaryReservationId : UUID.randomUUID();
            String rowIdempKey = items.size() == 1 ? idempotencyKey : idempotencyKey + ":" + skuId;

            jdbcTemplate.update(
                    """
                    INSERT INTO inventory_reservation (
                        reservation_id, sku_id, warehouse_id, quantity, reference_type,
                        reference_id, idempotency_key, status, expires_at, created_at, updated_at
                    ) VALUES (
                        ?, ?, ?, ?, ?,
                        ?, ?, 'ACTIVE', CURRENT_TIMESTAMP + (? || ' minutes')::interval, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                    )
                    """,
                    rowReservationId, skuId, warehouseId, quantity, referenceType,
                    referenceId, rowIdempKey, ttlMinutes
            );

            log.info("Reserved [{}] units for SKU [{}] in warehouse [{}] for reference [{}]",
                    quantity, skuId, warehouseId, referenceId);
        }

        return Map.of(
                "reservationId", primaryReservationId.toString(),
                "status", "ACTIVE"
        );
    }

    /**
     * Commit reservation: deducts quantity_reserved & quantity_on_hand, records stock_movement,
     * updates catalog_svc.product_variants.stock_quantity, and inserts stock_allocation.
     */
    @Transactional
    public Map<String, Object> commitReservation(String identifier, Map<String, Object> requestBody) {
        UUID targetId = null;
        try {
            if (identifier != null && !identifier.isBlank()) {
                targetId = UUID.fromString(identifier.trim());
            }
        } catch (Exception ignored) {}

        UUID orderId = null;
        if (requestBody != null && requestBody.get("orderId") != null) {
            try {
                orderId = UUID.fromString(requestBody.get("orderId").toString().trim());
            } catch (Exception ignored) {}
        }
        if (orderId == null && targetId != null) {
            orderId = targetId;
        }

        // Find active reservations matching targetId (reservation_id or reference_id) or orderId
        List<Map<String, Object>> reservations = Collections.emptyList();
        if (targetId != null || orderId != null) {
            reservations = jdbcTemplate.queryForList(
                    """
                    SELECT r.reservation_id, r.sku_id, r.warehouse_id, r.quantity, r.reference_id, r.reference_type,
                           i.quantity_on_hand, i.quantity_reserved
                    FROM inventory_reservation r
                    JOIN inventory i ON r.sku_id = i.sku_id AND r.warehouse_id = i.warehouse_id
                    WHERE (r.reservation_id = ? OR r.reference_id = ? OR r.reference_id = ?)
                      AND r.status = 'ACTIVE'
                    FOR UPDATE OF r, i
                    """,
                    targetId, targetId, orderId
            );
        }

        if (!reservations.isEmpty()) {
            for (Map<String, Object> res : reservations) {
                UUID resId = (UUID) res.get("reservation_id");
                UUID skuId = (UUID) res.get("sku_id");
                UUID warehouseId = (UUID) res.get("warehouse_id");
                int qty = ((Number) res.get("quantity")).intValue();
                int onHandBefore = ((Number) res.get("quantity_on_hand")).intValue();
                int onHandAfter = Math.max(0, onHandBefore - qty);

                // Mark reservation COMMITTED
                jdbcTemplate.update(
                        """
                        UPDATE inventory_reservation
                        SET status = 'COMMITTED', committed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                        WHERE reservation_id = ?
                        """,
                        resId
                );

                // Deduct both quantity_reserved and quantity_on_hand
                jdbcTemplate.update(
                        """
                        UPDATE inventory
                        SET quantity_reserved = GREATEST(0, quantity_reserved - ?),
                            quantity_on_hand = GREATEST(0, quantity_on_hand - ?),
                            updated_at = CURRENT_TIMESTAMP
                        WHERE sku_id = ? AND warehouse_id = ?
                        """,
                        qty, qty, skuId, warehouseId
                );

                // Record stock_movement
                String idempKey = "COMMIT:" + resId + ":" + skuId;
                jdbcTemplate.update(
                        """
                        INSERT INTO stock_movement (
                            sku_id, warehouse_id, movement_type, quantity,
                            quantity_before, quantity_after, reference_type, reference_id,
                            idempotency_key, note, created_at
                        ) VALUES (
                            ?, ?, 'ORDER_FULFILLMENT', ?,
                            ?, ?, 'ORDER', ?,
                            ?, ?, CURRENT_TIMESTAMP
                        ) ON CONFLICT (idempotency_key) DO NOTHING
                        """,
                        skuId, warehouseId, -qty,
                        onHandBefore, onHandAfter, orderId,
                        idempKey, "Stock committed for Order " + orderId
                );

                // Insert stock_allocation
                try {
                    jdbcTemplate.update(
                            """
                            INSERT INTO stock_allocation (
                                allocation_id, reservation_id, order_id, sku_id, warehouse_id, quantity, status, created_at, updated_at
                            ) VALUES (
                                gen_random_uuid(), ?, ?, ?, ?, ?, 'ALLOCATED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                            )
                            """,
                            resId, orderId, skuId, warehouseId, qty
                    );
                } catch (Exception ex) {
                    log.warn("Could not insert stock_allocation for reservation [{}]: {}", resId, ex.getMessage());
                }

                // Sync catalog_svc.product_variants.stock_quantity
                try {
                    jdbcTemplate.update(
                            """
                            UPDATE catalog_svc.product_variants
                            SET stock_quantity = GREATEST(0, stock_quantity - ?),
                                updated_at = CURRENT_TIMESTAMP
                            WHERE id = ?
                            """,
                            qty, skuId
                    );
                } catch (Exception e) {
                    log.warn("Could not sync catalog_svc.product_variants for sku [{}]: {}", skuId, e.getMessage());
                }

                log.info("Committed reservation [{}] for SKU [{}], qty [{}] on order [{}]",
                        resId, skuId, qty, orderId);
            }

            return Map.of("status", "COMMITTED", "orderId", orderId != null ? orderId.toString() : (identifier != null ? identifier : ""));
        }

        // Fallback: If no ACTIVE reservation was found, but orderId is present, check if we need to deduct directly
        if (orderId != null) {
            deductOrderStockDirectly(orderId);
            return Map.of("status", "COMMITTED", "orderId", orderId.toString());
        }

        log.info("No active reservations found to commit for identifier [{}]", identifier);
        return Map.of("status", "COMMITTED", "identifier", identifier != null ? identifier : "");
    }

    /**
     * Release active reservation when cancelled / expired.
     */
    @Transactional
    public Map<String, Object> releaseReservation(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            return Map.of("status", "RELEASED");
        }

        UUID targetId;
        try {
            targetId = UUID.fromString(identifier.trim());
        } catch (Exception e) {
            return Map.of("status", "RELEASED");
        }

        List<Map<String, Object>> reservations = jdbcTemplate.queryForList(
                """
                SELECT r.reservation_id, r.sku_id, r.warehouse_id, r.quantity, r.reference_id
                FROM inventory_reservation r
                WHERE (r.reservation_id = ? OR r.reference_id = ?)
                  AND r.status = 'ACTIVE'
                FOR UPDATE
                """,
                targetId, targetId
        );

        for (Map<String, Object> res : reservations) {
            UUID resId = (UUID) res.get("reservation_id");
            UUID skuId = (UUID) res.get("sku_id");
            UUID warehouseId = (UUID) res.get("warehouse_id");
            int qty = ((Number) res.get("quantity")).intValue();

            jdbcTemplate.update(
                    """
                    UPDATE inventory_reservation
                    SET status = 'RELEASED', released_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                    WHERE reservation_id = ?
                    """,
                    resId
            );

            jdbcTemplate.update(
                    """
                    UPDATE inventory
                    SET quantity_reserved = GREATEST(0, quantity_reserved - ?),
                        updated_at = CURRENT_TIMESTAMP
                    WHERE sku_id = ? AND warehouse_id = ?
                    """,
                    qty, skuId, warehouseId
            );

            log.info("Released reservation [{}] for SKU [{}], qty [{}]", resId, skuId, qty);
        }

        return Map.of("status", "RELEASED", "reservationId", identifier);
    }

    /**
     * Event consumer for order.paid.v1
     */
    @Transactional
    public void handleOrderPaidEvent(InternalEventRequest request) {
        log.info("Handling order.paid.v1 event [{}]", request.getEventId());

        if (isEventProcessed(request.getEventId())) {
            log.info("Event [{}] already processed; skipping", request.getEventId());
            return;
        }

        recordInboxEvent(request);

        Map<String, Object> payload = request.getPayload();
        if (payload != null && payload.get("orderId") != null) {
            UUID orderId = UUID.fromString(payload.get("orderId").toString());
            String checkoutId = payload.get("checkoutId") != null ? payload.get("checkoutId").toString() : null;

            // First attempt to commit any reservation
            String targetLookup = checkoutId != null ? checkoutId : orderId.toString();
            commitReservation(targetLookup, Map.of("orderId", orderId));

            // Ensure stock is deducted even if there was no prior reservation
            deductOrderStockDirectly(orderId);
        }

        markEventProcessed(request.getEventId());
    }

    /**
     * Event consumer for order.cancelled.v1
     */
    @Transactional
    public void handleOrderCancelledEvent(InternalEventRequest request) {
        log.info("Handling order.cancelled.v1 event [{}]", request.getEventId());

        if (isEventProcessed(request.getEventId())) {
            log.info("Event [{}] already processed; skipping", request.getEventId());
            return;
        }

        recordInboxEvent(request);

        Map<String, Object> payload = request.getPayload();
        if (payload != null && payload.get("orderId") != null) {
            UUID orderId = UUID.fromString(payload.get("orderId").toString());
            String checkoutId = payload.get("checkoutId") != null ? payload.get("checkoutId").toString() : null;

            // Release any active reservations
            if (checkoutId != null) {
                releaseReservation(checkoutId);
            }
            releaseReservation(orderId.toString());

            // If order was already fulfilled/committed, restore stock
            restoreStockForCancelledOrder(orderId, payload);
        }

        markEventProcessed(request.getEventId());
    }

    private void deductOrderStockDirectly(UUID orderId) {
        // Check if stock_movement for this order already exists
        Integer count = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM stock_movement WHERE reference_type = 'ORDER' AND reference_id = ? AND movement_type = 'ORDER_FULFILLMENT'",
                Integer.class,
                orderId
        );
        if (count != null && count > 0) {
            log.info("Stock for order [{}] has already been deducted; skipping duplicate deduction", orderId);
            return;
        }

        // Query order items from commerce_svc.order_item
        List<Map<String, Object>> items = jdbcTemplate.queryForList(
                "SELECT sku_id, quantity FROM commerce_svc.order_item WHERE order_id = ?",
                orderId
        );
        if (items.isEmpty()) {
            log.warn("No items found for order [{}] in commerce_svc.order_item", orderId);
            return;
        }

        for (Map<String, Object> item : items) {
            UUID skuId = (UUID) item.get("sku_id");
            int qty = ((Number) item.get("quantity")).intValue();

            List<Map<String, Object>> invRows = jdbcTemplate.queryForList(
                    """
                    SELECT warehouse_id, quantity_on_hand, quantity_reserved
                    FROM inventory
                    WHERE sku_id = ?
                    ORDER BY (quantity_on_hand - quantity_reserved - quantity_unavailable) DESC
                    LIMIT 1
                    FOR UPDATE
                    """,
                    skuId
            );

            if (!invRows.isEmpty()) {
                Map<String, Object> inv = invRows.get(0);
                UUID warehouseId = (UUID) inv.get("warehouse_id");
                int onHandBefore = ((Number) inv.get("quantity_on_hand")).intValue();
                int onHandAfter = Math.max(0, onHandBefore - qty);

                jdbcTemplate.update(
                        """
                        UPDATE inventory
                        SET quantity_on_hand = GREATEST(0, quantity_on_hand - ?),
                            updated_at = CURRENT_TIMESTAMP
                        WHERE sku_id = ? AND warehouse_id = ?
                        """,
                        qty, skuId, warehouseId
                );

                String idempKey = "DIRECT_ORDER:" + orderId + ":" + skuId;
                jdbcTemplate.update(
                        """
                        INSERT INTO stock_movement (
                            sku_id, warehouse_id, movement_type, quantity,
                            quantity_before, quantity_after, reference_type, reference_id,
                            idempotency_key, note, created_at
                        ) VALUES (
                            ?, ?, 'ORDER_FULFILLMENT', ?,
                            ?, ?, 'ORDER', ?,
                            ?, ?, CURRENT_TIMESTAMP
                        ) ON CONFLICT (idempotency_key) DO NOTHING
                        """,
                        skuId, warehouseId, -qty,
                        onHandBefore, onHandAfter, orderId,
                        idempKey, "Direct deduction for Order " + orderId
                );

                try {
                    jdbcTemplate.update(
                            """
                            UPDATE catalog_svc.product_variants
                            SET stock_quantity = GREATEST(0, stock_quantity - ?),
                                updated_at = CURRENT_TIMESTAMP
                            WHERE id = ?
                            """,
                            qty, skuId
                    );
                } catch (Exception e) {
                    log.warn("Could not sync catalog_svc.product_variants for sku [{}]: {}", skuId, e.getMessage());
                }

                log.info("Direct stock deduction completed for Order [{}], SKU [{}], qty [{}]",
                        orderId, skuId, qty);
            }
        }
    }

    private void restoreStockForCancelledOrder(UUID orderId, Map<String, Object> payload) {
        Integer returnCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM stock_movement WHERE reference_type = 'ORDER' AND reference_id = ? AND movement_type = 'RETURN'",
                Integer.class,
                orderId
        );
        if (returnCount != null && returnCount > 0) {
            log.info("Stock for order [{}] was already restored; skipping duplicate restoration", orderId);
            return;
        }

        // Query previously deducted movements for this order
        List<Map<String, Object>> fulfilledMovements = jdbcTemplate.queryForList(
                """
                SELECT sku_id, warehouse_id, ABS(quantity) AS quantity
                FROM stock_movement
                WHERE reference_type = 'ORDER' AND reference_id = ? AND movement_type = 'ORDER_FULFILLMENT'
                """,
                orderId
        );

        for (Map<String, Object> mov : fulfilledMovements) {
            UUID skuId = (UUID) mov.get("sku_id");
            UUID warehouseId = (UUID) mov.get("warehouse_id");
            int qty = ((Number) mov.get("quantity")).intValue();

            List<Integer> onHandRows = jdbcTemplate.queryForList(
                    "SELECT quantity_on_hand FROM inventory WHERE sku_id = ? AND warehouse_id = ?",
                    Integer.class,
                    skuId, warehouseId
            );
            int onHandBefore = onHandRows.isEmpty() ? 0 : onHandRows.get(0);
            int onHandAfter = onHandBefore + qty;

            jdbcTemplate.update(
                    """
                    UPDATE inventory
                    SET quantity_on_hand = quantity_on_hand + ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE sku_id = ? AND warehouse_id = ?
                    """,
                    qty, skuId, warehouseId
            );

            String idempKey = "RETURN:" + orderId + ":" + skuId;
            jdbcTemplate.update(
                    """
                    INSERT INTO stock_movement (
                        sku_id, warehouse_id, movement_type, quantity,
                        quantity_before, quantity_after, reference_type, reference_id,
                        idempotency_key, note, created_at
                    ) VALUES (
                        ?, ?, 'RETURN', ?,
                        ?, ?, 'ORDER', ?,
                        ?, ?, CURRENT_TIMESTAMP
                    ) ON CONFLICT (idempotency_key) DO NOTHING
                    """,
                    skuId, warehouseId, qty,
                    onHandBefore, onHandAfter, orderId,
                    idempKey, "Stock returned for Cancelled Order " + orderId
            );

            try {
                jdbcTemplate.update(
                        """
                        UPDATE catalog_svc.product_variants
                        SET stock_quantity = stock_quantity + ?,
                            updated_at = CURRENT_TIMESTAMP
                        WHERE id = ?
                        """,
                        qty, skuId
                );
            } catch (Exception e) {
                log.warn("Could not sync catalog_svc.product_variants on restore for sku [{}]: {}", skuId, e.getMessage());
            }

            log.info("Stock restored for cancelled order [{}], SKU [{}], qty [{}]", orderId, skuId, qty);
        }
    }

    private boolean isEventProcessed(UUID eventId) {
        List<String> statuses = jdbcTemplate.queryForList(
                "SELECT status FROM inbox_event WHERE event_id = ?",
                String.class,
                eventId
        );
        return !statuses.isEmpty() && "PROCESSED".equalsIgnoreCase(statuses.get(0));
    }

    private void recordInboxEvent(InternalEventRequest request) {
        List<String> statuses = jdbcTemplate.queryForList(
                "SELECT status FROM inbox_event WHERE event_id = ?",
                String.class,
                request.getEventId()
        );
        if (statuses.isEmpty()) {
            String payloadJson = "{}";
            try {
                payloadJson = objectMapper.writeValueAsString(request.getPayload());
            } catch (Exception ignored) {}

            jdbcTemplate.update(
                    """
                    INSERT INTO inbox_event (event_id, event_type, source_service, payload, trace_id, status, received_at)
                    VALUES (?, ?, ?, ?::jsonb, ?, 'RECEIVED', CURRENT_TIMESTAMP)
                    """,
                    request.getEventId(),
                    request.getEventType(),
                    request.getSourceService(),
                    payloadJson,
                    request.getTraceId()
            );
        }
    }

    private void markEventProcessed(UUID eventId) {
        jdbcTemplate.update(
                """
                UPDATE inbox_event
                SET status = 'PROCESSED', processed_at = CURRENT_TIMESTAMP
                WHERE event_id = ?
                """,
                eventId
        );
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> parseItems(Object itemsObj) {
        if (itemsObj instanceof List<?> list) {
            List<Map<String, Object>> result = new ArrayList<>();
            for (Object o : list) {
                if (o instanceof Map<?, ?> map) {
                    result.add((Map<String, Object>) map);
                }
            }
            return result;
        }
        return Collections.emptyList();
    }
}
