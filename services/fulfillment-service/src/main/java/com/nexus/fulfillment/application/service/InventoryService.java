package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.InternalEventRequest;
import com.nexus.fulfillment.infrastructure.client.CatalogInternalClient;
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
    private final CatalogInternalClient catalogInternalClient;

    /**
     * Create an inventory reservation for checkout / order / auction.
     * Checks available stock, locks rows, increments quantity_reserved, and writes inventory_reservation.
     * Supports both checkout (items list) and auction (flat sku_id/quantity) formats.
     */
    @Transactional
    public Map<String, Object> createReservation(Map<String, Object> request) {
        if (request == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "Reservation request body is required");
        }

        String referenceType = request.getOrDefault("referenceType",
                request.getOrDefault("reference_type", "CHECKOUT")).toString();

        UUID referenceId = null;
        Object refIdObj = request.get("referenceId");
        if (refIdObj == null) refIdObj = request.get("reference_id");
        if (refIdObj == null) refIdObj = request.get("auctionId");
        if (refIdObj == null) refIdObj = request.get("auction_id");
        if (refIdObj == null) refIdObj = request.get("checkoutId");
        if (refIdObj == null) refIdObj = request.get("checkout_id");
        if (refIdObj == null) refIdObj = request.get("orderId");
        if (refIdObj == null) refIdObj = request.get("order_id");

        if (refIdObj == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "referenceId is required");
        }
        try {
            referenceId = UUID.fromString(refIdObj.toString().trim());
        } catch (Exception e) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "Invalid referenceId format: " + refIdObj);
        }

        String idempotencyKey;
        if (request.get("idempotencyKey") != null) {
            idempotencyKey = request.get("idempotencyKey").toString();
        } else if (request.get("idempotency_key") != null) {
            idempotencyKey = request.get("idempotency_key").toString();
        } else {
            idempotencyKey = UUID.randomUUID().toString();
        }

        int ttlMinutes = 15;
        if (request.get("ttl_seconds") != null || request.get("ttlSeconds") != null) {
            Object secObj = request.get("ttl_seconds") != null ? request.get("ttl_seconds") : request.get("ttlSeconds");
            long sec = ((Number) secObj).longValue();
            ttlMinutes = (int) Math.max(1, Math.ceil(sec / 60.0));
        } else if (request.get("ttlMinutes") != null || request.get("ttl_minutes") != null) {
            Object minObj = request.get("ttlMinutes") != null ? request.get("ttlMinutes") : request.get("ttl_minutes");
            ttlMinutes = ((Number) minObj).intValue();
        }

        // Idempotency check: if reservation with this idempotency key or active ref exists
        List<Map<String, Object>> existingList = jdbcTemplate.queryForList(
                "SELECT reservation_id, status FROM inventory_reservation WHERE idempotency_key = ? OR (reference_id = ? AND status = 'ACTIVE') LIMIT 1",
                idempotencyKey, referenceId
        );
        if (!existingList.isEmpty()) {
            Map<String, Object> existing = existingList.get(0);
            String existingId = existing.get("reservation_id").toString();
            String existingStatus = existing.get("status").toString();
            log.info("Idempotent hit: Returning existing reservation [{}] with status [{}]", existingId, existingStatus);
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("reservationId", existingId);
            resp.put("reservation_id", existingId);
            resp.put("status", existingStatus);
            resp.put("data", Map.of(
                    "reservationId", existingId,
                    "reservation_id", existingId,
                    "status", existingStatus
            ));
            return resp;
        }

        List<Map<String, Object>> items = parseItems(request);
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

            log.info("Reserved [{}] units for SKU [{}] in warehouse [{}] for reference [{}] (type: {})",
                    quantity, skuId, warehouseId, referenceId, referenceType);
        }

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("reservationId", primaryReservationId.toString());
        response.put("reservation_id", primaryReservationId.toString());
        response.put("status", "ACTIVE");
        response.put("data", Map.of(
                "reservationId", primaryReservationId.toString(),
                "reservation_id", primaryReservationId.toString(),
                "status", "ACTIVE"
        ));
        return response;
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
        UUID secondaryLookupId = null;
        if (requestBody != null) {
            Object orderIdObj = requestBody.get("orderId");
            if (orderIdObj == null) orderIdObj = requestBody.get("order_id");
            if (orderIdObj != null) {
                try {
                    orderId = UUID.fromString(orderIdObj.toString().trim());
                } catch (Exception ignored) {}
            }
            Object secondaryObj = requestBody.get("checkoutId");
            if (secondaryObj == null) secondaryObj = requestBody.get("checkout_id");
            if (secondaryObj == null) secondaryObj = requestBody.get("auctionId");
            if (secondaryObj == null) secondaryObj = requestBody.get("auction_id");
            if (secondaryObj != null) {
                try {
                    secondaryLookupId = UUID.fromString(secondaryObj.toString().trim());
                } catch (Exception ignored) {}
            }
            if (targetId == null) {
                Object resIdObj = requestBody.get("reservationId");
                if (resIdObj == null) resIdObj = requestBody.get("reservation_id");
                if (resIdObj != null) {
                    try {
                        targetId = UUID.fromString(resIdObj.toString().trim());
                    } catch (Exception ignored) {}
                } else if (secondaryLookupId != null) {
                    targetId = secondaryLookupId;
                }
            }
        }
        if (orderId == null && targetId != null) {
            orderId = targetId;
        }

        // Find active reservations matching targetId (reservation_id or reference_id), orderId, or checkoutId/auctionId
        List<Map<String, Object>> reservations = Collections.emptyList();
        if (targetId != null || orderId != null || secondaryLookupId != null) {
            UUID effectiveSecondary = secondaryLookupId != null ? secondaryLookupId : orderId;
            reservations = jdbcTemplate.queryForList(
                    """
                    SELECT r.reservation_id, r.sku_id, r.warehouse_id, r.quantity, r.reference_id, r.reference_type,
                           i.quantity_on_hand, i.quantity_reserved
                    FROM inventory_reservation r
                    JOIN inventory i ON r.sku_id = i.sku_id AND r.warehouse_id = i.warehouse_id
                    WHERE (r.reservation_id = ? OR r.reference_id = ? OR r.reference_id = ? OR r.reference_id = ?)
                      AND r.status = 'ACTIVE'
                    FOR UPDATE OF r, i
                    """,
                    targetId, targetId, orderId, effectiveSecondary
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

                boolean alreadyDeductedForOrder = false;
                if (orderId != null) {
                    Integer existingFulfillmentCount = jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM stock_movement WHERE reference_type = 'ORDER' AND reference_id = ? AND movement_type = 'ORDER_FULFILLMENT' AND sku_id = ?",
                            Integer.class,
                            orderId,
                            skuId
                    );
                    alreadyDeductedForOrder = existingFulfillmentCount != null && existingFulfillmentCount > 0;
                }

                // Mark reservation COMMITTED
                jdbcTemplate.update(
                        """
                        UPDATE inventory_reservation
                        SET status = 'COMMITTED', committed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                        WHERE reservation_id = ?
                        """,
                        resId
                );

                if (alreadyDeductedForOrder) {
                    // Stock on hand was already deducted directly for this order; only clear locked reservation quantity
                    jdbcTemplate.update(
                            """
                            UPDATE inventory
                            SET quantity_reserved = GREATEST(0, quantity_reserved - ?),
                                updated_at = CURRENT_TIMESTAMP
                            WHERE sku_id = ? AND warehouse_id = ?
                            """,
                            qty, skuId, warehouseId
                    );
                } else {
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

                    // Sync catalog stock_quantity via internal API (decoupled)
                    catalogInternalClient.adjustStock(skuId, -qty);
                }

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

                log.info("Committed reservation [{}] for SKU [{}], qty [{}] on order [{}] (alreadyDeducted={})",
                        resId, skuId, qty, orderId, alreadyDeductedForOrder);
            }

            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("status", "COMMITTED");
            resp.put("orderId", orderId != null ? orderId.toString() : (identifier != null ? identifier : ""));
            resp.put("reservationId", identifier != null ? identifier : "");
            resp.put("reservation_id", identifier != null ? identifier : "");
            resp.put("data", Map.of("status", "COMMITTED"));
            return resp;
        }

        // Fallback: If no ACTIVE reservation was found, but orderId is present, check if we need to deduct directly
        if (orderId != null) {
            deductOrderStockDirectly(orderId);
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("status", "COMMITTED");
            resp.put("orderId", orderId.toString());
            resp.put("reservationId", identifier != null ? identifier : orderId.toString());
            resp.put("reservation_id", identifier != null ? identifier : orderId.toString());
            resp.put("data", Map.of("status", "COMMITTED"));
            return resp;
        }

        log.info("No active reservations found to commit for identifier [{}]", identifier);
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("status", "COMMITTED");
        resp.put("identifier", identifier != null ? identifier : "");
        resp.put("data", Map.of("status", "COMMITTED"));
        return resp;
    }

    /**
     * Release active reservation when cancelled / expired. Overload with identifier only.
     */
    public Map<String, Object> releaseReservation(String identifier) {
        return releaseReservation(identifier, null);
    }

    /**
     * Release active reservation when cancelled / expired. Supports request body with reference_id and reason.
     */
    @Transactional
    public Map<String, Object> releaseReservation(String identifier, Map<String, Object> requestBody) {
        UUID targetId = null;
        try {
            if (identifier != null && !identifier.isBlank()) {
                targetId = UUID.fromString(identifier.trim());
            }
        } catch (Exception ignored) {}

        UUID secondaryId = null;
        String reason = "RELEASED";
        if (requestBody != null) {
            if (requestBody.get("reason") != null) {
                reason = requestBody.get("reason").toString();
            }
            Object refIdObj = requestBody.get("reference_id");
            if (refIdObj == null) refIdObj = requestBody.get("referenceId");
            if (refIdObj == null) refIdObj = requestBody.get("auctionId");
            if (refIdObj == null) refIdObj = requestBody.get("auction_id");
            if (refIdObj == null) refIdObj = requestBody.get("orderId");
            if (refIdObj == null) refIdObj = requestBody.get("order_id");
            if (refIdObj != null) {
                try {
                    secondaryId = UUID.fromString(refIdObj.toString().trim());
                } catch (Exception ignored) {}
            }
        }

        if (targetId == null && secondaryId == null) {
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("status", "RELEASED");
            resp.put("reservationId", identifier != null ? identifier : "");
            resp.put("reservation_id", identifier != null ? identifier : "");
            resp.put("data", Map.of("status", "RELEASED"));
            return resp;
        }

        String sql;
        List<Object> params = new ArrayList<>();
        if (targetId != null && secondaryId != null) {
            sql = """
                SELECT r.reservation_id, r.sku_id, r.warehouse_id, r.quantity, r.reference_id, r.reference_type
                FROM inventory_reservation r
                WHERE (r.reservation_id = ? OR r.reference_id = ? OR r.reservation_id = ? OR r.reference_id = ?)
                  AND r.status = 'ACTIVE'
                FOR UPDATE
                """;
            params.add(targetId);
            params.add(targetId);
            params.add(secondaryId);
            params.add(secondaryId);
        } else {
            UUID idToUse = targetId != null ? targetId : secondaryId;
            sql = """
                SELECT r.reservation_id, r.sku_id, r.warehouse_id, r.quantity, r.reference_id, r.reference_type
                FROM inventory_reservation r
                WHERE (r.reservation_id = ? OR r.reference_id = ?)
                  AND r.status = 'ACTIVE'
                FOR UPDATE
                """;
            params.add(idToUse);
            params.add(idToUse);
        }

        List<Map<String, Object>> reservations = jdbcTemplate.queryForList(sql, params.toArray());

        for (Map<String, Object> res : reservations) {
            UUID resId = (UUID) res.get("reservation_id");
            UUID skuId = (UUID) res.get("sku_id");
            UUID warehouseId = (UUID) res.get("warehouse_id");
            int qty = ((Number) res.get("quantity")).intValue();
            Object refId = res.get("reference_id");
            String refType = res.get("reference_type") != null ? res.get("reference_type").toString() : "";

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

            log.info("Released reservation [{}] for reference [{}] (type: {}), SKU [{}], qty [{}] with reason [{}]",
                    resId, refId, refType, skuId, qty, reason);
        }

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("status", "RELEASED");
        resp.put("reservationId", identifier != null ? identifier : "");
        resp.put("reservation_id", identifier != null ? identifier : "");
        resp.put("data", Map.of("status", "RELEASED"));
        return resp;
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
            String auctionId = payload.get("auctionId") != null ? payload.get("auctionId").toString() : null;

            // First attempt to commit any reservation
            String targetLookup = checkoutId != null
                    ? checkoutId
                    : (auctionId != null ? auctionId : orderId.toString());
            Map<String, Object> commitReq = new HashMap<>();
            commitReq.put("orderId", orderId);
            if (checkoutId != null) {
                commitReq.put("checkoutId", checkoutId);
            }
            if (auctionId != null) {
                commitReq.put("auctionId", auctionId);
            }
            commitReservation(targetLookup, commitReq);

            // Ensure stock is deducted even if there was no prior reservation
            deductOrderStockDirectly(orderId);
        }

        markEventProcessed(request.getEventId());
    }

    /**
     * Event consumer for order.cancelled.v1 / order.refunded.v1
     */
    @Transactional
    public void handleOrderCancelledEvent(InternalEventRequest request) {
        log.info("Handling order cancellation/refund event [{}] (type: {})", request.getEventId(), request.getEventType());

        if (isEventProcessed(request.getEventId())) {
            log.info("Event [{}] already processed; skipping", request.getEventId());
            return;
        }

        recordInboxEvent(request);

        Map<String, Object> payload = request.getPayload();
        if (payload != null) {
            Object orderIdObj = payload.get("orderId") != null ? payload.get("orderId") : payload.get("order_id");
            Object checkoutIdObj = payload.get("checkoutId") != null ? payload.get("checkoutId") : payload.get("checkout_id");
            Object auctionIdObj = payload.get("auctionId") != null ? payload.get("auctionId") : payload.get("auction_id");

            if (checkoutIdObj != null) {
                releaseReservation(checkoutIdObj.toString());
            }
            if (auctionIdObj != null) {
                releaseReservation(auctionIdObj.toString());
            }

            if (orderIdObj != null) {
                UUID orderId = UUID.fromString(orderIdObj.toString());
                releaseReservation(orderId.toString());

                // If order was already fulfilled/committed, restore stock
                restoreStockForCancelledOrder(orderId, payload);
            }
        }

        markEventProcessed(request.getEventId());
    }

    /**
     * Event consumer for auction.cancelled.v1
     */
    @Transactional
    public void handleAuctionCancelledEvent(InternalEventRequest request) {
        log.info("Handling auction.cancelled event [{}]", request.getEventId());
        if (isEventProcessed(request.getEventId())) {
            log.info("Event [{}] already processed; skipping", request.getEventId());
            return;
        }

        recordInboxEvent(request);
        processAuctionRelease(request.getPayload(), "AUCTION_CANCELLED");
        markEventProcessed(request.getEventId());
    }

    /**
     * Event consumer for auction.failed.v1
     */
    @Transactional
    public void handleAuctionFailedEvent(InternalEventRequest request) {
        log.info("Handling auction.failed event [{}]", request.getEventId());
        if (isEventProcessed(request.getEventId())) {
            log.info("Event [{}] already processed; skipping", request.getEventId());
            return;
        }

        recordInboxEvent(request);
        processAuctionRelease(request.getPayload(), "AUCTION_FAILED");
        markEventProcessed(request.getEventId());
    }

    /**
     * Event consumer for auction.payment.timeout.v1
     */
    @Transactional
    public void handleAuctionPaymentTimeoutEvent(InternalEventRequest request) {
        log.info("Handling auction.payment.timeout event [{}]", request.getEventId());
        if (isEventProcessed(request.getEventId())) {
            log.info("Event [{}] already processed; skipping", request.getEventId());
            return;
        }

        recordInboxEvent(request);
        processAuctionRelease(request.getPayload(), "AUCTION_PAYMENT_TIMEOUT");
        markEventProcessed(request.getEventId());
    }

    /**
     * Event consumer for auction.completed.v1
     */
    @Transactional
    public void handleAuctionCompletedEvent(InternalEventRequest request) {
        log.info("Handling auction.completed event [{}]", request.getEventId());
        if (isEventProcessed(request.getEventId())) {
            log.info("Event [{}] already processed; skipping", request.getEventId());
            return;
        }

        recordInboxEvent(request);

        Map<String, Object> payload = request.getPayload();
        if (payload != null) {
            String reservationId = payload.get("reservationId") != null ? payload.get("reservationId").toString() : null;
            String auctionId = payload.get("auctionId") != null ? payload.get("auctionId").toString() : null;
            String orderId = payload.get("orderId") != null ? payload.get("orderId").toString() : null;

            String targetLookup = reservationId != null ? reservationId : (auctionId != null ? auctionId : orderId);
            if (targetLookup != null) {
                Map<String, Object> reqBody = new HashMap<>();
                if (orderId != null) reqBody.put("orderId", orderId);
                commitReservation(targetLookup, reqBody);
            }
        }

        markEventProcessed(request.getEventId());
    }

    /**
     * Helper to process auction reservation release from event payload
     */
    private void processAuctionRelease(Map<String, Object> payload, String defaultReason) {
        if (payload == null) return;
        String reason = payload.get("cancelReason") != null ? payload.get("cancelReason").toString() : defaultReason;
        String reservationId = payload.get("reservationId") != null ? payload.get("reservationId").toString() : null;
        if (reservationId == null && payload.get("inventoryReservationId") != null) {
            reservationId = payload.get("inventoryReservationId").toString();
        }
        String auctionId = payload.get("auctionId") != null ? payload.get("auctionId").toString() : null;

        Map<String, Object> req = new HashMap<>();
        req.put("reason", reason);
        if (auctionId != null) req.put("reference_id", auctionId);

        if (reservationId != null && !reservationId.isBlank()) {
            releaseReservation(reservationId, req);
        } else if (auctionId != null) {
            releaseReservation(auctionId, req);
        }
    }

    /**
     * Scheduled job method: automatically scans and releases reservations that expired past expires_at
     */
    @Transactional
    public int releaseExpiredReservations(int batchSize) {
        List<Map<String, Object>> expiredReservations = jdbcTemplate.queryForList(
                """
                SELECT r.reservation_id, r.sku_id, r.warehouse_id, r.quantity, r.reference_type, r.reference_id
                FROM inventory_reservation r
                WHERE r.status = 'ACTIVE' AND r.expires_at <= CURRENT_TIMESTAMP
                ORDER BY r.expires_at ASC
                LIMIT ?
                FOR UPDATE SKIP LOCKED
                """,
                batchSize
        );

        if (expiredReservations.isEmpty()) {
            return 0;
        }

        for (Map<String, Object> r : expiredReservations) {
            UUID resId = (UUID) r.get("reservation_id");
            UUID skuId = (UUID) r.get("sku_id");
            UUID whId = (UUID) r.get("warehouse_id");
            int qty = ((Number) r.get("quantity")).intValue();
            Object refId = r.get("reference_id");
            String refType = r.get("reference_type") != null ? r.get("reference_type").toString() : "";

            jdbcTemplate.update(
                    """
                    UPDATE inventory_reservation
                    SET status = 'EXPIRED', updated_at = CURRENT_TIMESTAMP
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
                    qty, skuId, whId
            );

            log.info("Auto-released EXPIRED reservation [{}] for reference [{}] (type: {}), SKU [{}], qty [{}]",
                    resId, refId, refType, skuId, qty);
        }

        log.info("Successfully auto-released {} expired reservation(s)", expiredReservations.size());
        return expiredReservations.size();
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

                // Sync catalog stock_quantity via internal API (decoupled)
                catalogInternalClient.adjustStock(skuId, -qty);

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

            // Sync catalog stock_quantity via internal API (decoupled)
            catalogInternalClient.adjustStock(skuId, qty);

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
    private List<Map<String, Object>> parseItems(Map<String, Object> request) {
        Object itemsObj = request.get("items");
        if (itemsObj == null) itemsObj = request.get("item_list");

        if (itemsObj instanceof List<?> list) {
            List<Map<String, Object>> result = new ArrayList<>();
            for (Object o : list) {
                if (o instanceof Map<?, ?> map) {
                    Map<String, Object> itemMap = new HashMap<>();
                    Object sku = map.get("skuId") != null ? map.get("skuId") : map.get("sku_id");
                    Object qty = map.get("quantity") != null ? map.get("quantity") : (map.get("qty") != null ? map.get("qty") : 1);
                    if (sku != null) {
                        itemMap.put("skuId", sku.toString());
                        itemMap.put("quantity", qty);
                        result.add(itemMap);
                    }
                }
            }
            if (!result.isEmpty()) {
                return result;
            }
        }

        // Direct single SKU in payload (used by auction-service)
        Object rootSku = request.get("sku_id") != null ? request.get("sku_id") : request.get("skuId");
        if (rootSku != null) {
            Object rootQty = request.get("quantity") != null ? request.get("quantity") : (request.get("qty") != null ? request.get("qty") : 1);
            return List.of(Map.of("skuId", rootSku.toString(), "quantity", rootQty));
        }

        return Collections.emptyList();
    }
}
