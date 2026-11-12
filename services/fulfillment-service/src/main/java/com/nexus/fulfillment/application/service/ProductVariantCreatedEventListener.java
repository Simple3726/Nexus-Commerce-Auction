package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.CatalogProductVariantCreatedEvent;
import com.nexus.fulfillment.application.dto.InternalEventRequest;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Consumes {@code catalog.product_variant_created.v1} events and initializes the variant's
 * {@code inventory} and {@code stock_movement} records idempotently.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ProductVariantCreatedEventListener {

    public static final String EVENT_TYPE = "catalog.product_variant_created.v1";
    public static final String EVENT_TYPE_UPDATED = "catalog.product_variant_updated.v1";
    public static final String MOVEMENT_TYPE_INITIAL_STOCK = "INITIAL_STOCK";
    public static final String MOVEMENT_TYPE_ADJUSTMENT = "STOCK_ADJUSTMENT";
    public static final String REFERENCE_TYPE_PRODUCT_VARIANT = "PRODUCT_VARIANT";
    public static final String DEFAULT_WAREHOUSE_CODE = "DEFAULT-WH";
    public static final String DEFAULT_WAREHOUSE_NAME = "Default Fulfillment Warehouse";

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    @Transactional
    public void onEvent(InternalEventRequest request) {
        if (request == null || request.getEventId() == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "eventId is required");
        }
        if (!EVENT_TYPE.equals(request.getEventType()) && !EVENT_TYPE_UPDATED.equals(request.getEventType())) {
            log.debug("Ignoring unsupported event type [{}] for event [{}]",
                    request.getEventType(), request.getEventId());
            return;
        }

        // 1. Idempotency guard via inbox_event
        List<String> existingStatuses = jdbcTemplate.queryForList(
                "SELECT status FROM inbox_event WHERE event_id = ?",
                String.class,
                request.getEventId()
        );
        if (!existingStatuses.isEmpty() && "PROCESSED".equalsIgnoreCase(existingStatuses.get(0))) {
            log.debug("Event [{}] already processed; skipping", request.getEventId());
            return;
        }

        String payloadJson = toJson(request.getPayload());
        if (existingStatuses.isEmpty()) {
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

        CatalogProductVariantCreatedEvent event = parsePayload(request.getPayload());
        if (EVENT_TYPE_UPDATED.equals(request.getEventType())) {
            updateVariantInventory(event, request.getEventId());
        } else {
            initializeVariantInventory(event);
        }

        jdbcTemplate.update(
                """
                UPDATE inbox_event
                SET status = 'PROCESSED', processed_at = CURRENT_TIMESTAMP, last_error = NULL
                WHERE event_id = ?
                """,
                request.getEventId()
        );
        log.info("Initialized inventory for variant [{}] (sku={}, initialStock={}) from event [{}]",
                event.variantId(), event.sku(), event.initialStock(), request.getEventId());
    }

    @Transactional
    public void updateVariantInventory(CatalogProductVariantCreatedEvent event, UUID eventId) {
        if (event == null || event.variantId() == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "variantId is required");
        }
        if (event.initialStock() < 0) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "stock must be non-negative");
        }

        UUID warehouseId = resolveWarehouseId(event.warehouseId());

        List<Integer> existingQty = jdbcTemplate.queryForList(
                "SELECT quantity_on_hand FROM inventory WHERE sku_id = ? AND warehouse_id = ?",
                Integer.class,
                event.variantId(),
                warehouseId
        );

        if (existingQty.isEmpty()) {
            jdbcTemplate.update(
                    """
                    INSERT INTO inventory (sku_id, warehouse_id, quantity_on_hand, quantity_reserved, quantity_unavailable)
                    VALUES (?, ?, ?, 0, 0)
                    ON CONFLICT (sku_id, warehouse_id) DO UPDATE SET quantity_on_hand = EXCLUDED.quantity_on_hand
                    """,
                    event.variantId(),
                    warehouseId,
                    event.initialStock()
            );
        } else {
            jdbcTemplate.update(
                    """
                    UPDATE inventory
                    SET quantity_on_hand = ?
                    WHERE sku_id = ? AND warehouse_id = ?
                    """,
                    event.initialStock(),
                    event.variantId(),
                    warehouseId
            );
        }

        int prevQty = existingQty.isEmpty() ? 0 : existingQty.get(0);
        int diff = event.initialStock() - prevQty;
        String idempotencyKey = MOVEMENT_TYPE_ADJUSTMENT + ":" + event.variantId() + ":" + (eventId != null ? eventId : UUID.randomUUID());
        String note = "Stock updated for SKU " + (event.sku() != null ? event.sku() : event.variantId());

        jdbcTemplate.update(
                """
                INSERT INTO stock_movement (
                    sku_id, warehouse_id, movement_type, quantity,
                    quantity_before, quantity_after, reference_type, reference_id,
                    idempotency_key, created_by_user_id, note
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (idempotency_key) DO NOTHING
                """,
                event.variantId(),
                warehouseId,
                MOVEMENT_TYPE_ADJUSTMENT,
                diff,
                prevQty,
                event.initialStock(),
                REFERENCE_TYPE_PRODUCT_VARIANT,
                event.variantId(),
                idempotencyKey,
                event.sellerId(),
                note
        );
    }

    @Transactional
    public void initializeVariantInventory(CatalogProductVariantCreatedEvent event) {
        if (event == null || event.variantId() == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "variantId is required");
        }
        if (event.initialStock() < 0) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "initialStock must be non-negative");
        }

        UUID warehouseId = resolveWarehouseId(event.warehouseId());

        jdbcTemplate.update(
                """
                INSERT INTO inventory (sku_id, warehouse_id, quantity_on_hand, quantity_reserved, quantity_unavailable)
                VALUES (?, ?, ?, 0, 0)
                ON CONFLICT (sku_id, warehouse_id) DO NOTHING
                """,
                event.variantId(),
                warehouseId,
                event.initialStock()
        );

        String idempotencyKey = MOVEMENT_TYPE_INITIAL_STOCK + ":" + event.variantId() + ":" + warehouseId;
        String note = "Initial stock for SKU " + (event.sku() != null ? event.sku() : event.variantId());
        jdbcTemplate.update(
                """
                INSERT INTO stock_movement (
                    sku_id, warehouse_id, movement_type, quantity,
                    quantity_before, quantity_after, reference_type, reference_id,
                    idempotency_key, created_by_user_id, note
                )
                VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (idempotency_key) DO NOTHING
                """,
                event.variantId(),
                warehouseId,
                MOVEMENT_TYPE_INITIAL_STOCK,
                event.initialStock(),
                event.initialStock(),
                REFERENCE_TYPE_PRODUCT_VARIANT,
                event.variantId(),
                idempotencyKey,
                event.sellerId(),
                note
        );
    }

    private UUID resolveWarehouseId(UUID requestedWarehouseId) {
        if (requestedWarehouseId != null) {
            List<UUID> matched = jdbcTemplate.queryForList(
                    "SELECT warehouse_id FROM warehouse WHERE warehouse_id = ? AND status = 'ACTIVE'",
                    UUID.class,
                    requestedWarehouseId
            );
            if (!matched.isEmpty()) {
                return matched.get(0);
            }
        }

        List<UUID> existing = jdbcTemplate.queryForList(
                "SELECT warehouse_id FROM warehouse WHERE status = 'ACTIVE' ORDER BY created_at ASC LIMIT 1",
                UUID.class
        );
        if (!existing.isEmpty()) {
            return existing.get(0);
        }

        jdbcTemplate.update(
                """
                INSERT INTO warehouse (warehouse_code, warehouse_name, status)
                VALUES (?, ?, 'ACTIVE')
                ON CONFLICT (warehouse_code) DO NOTHING
                """,
                DEFAULT_WAREHOUSE_CODE,
                DEFAULT_WAREHOUSE_NAME
        );
        List<UUID> created = jdbcTemplate.queryForList(
                "SELECT warehouse_id FROM warehouse WHERE warehouse_code = ?",
                UUID.class,
                DEFAULT_WAREHOUSE_CODE
        );
        return created.get(0);
    }

    private CatalogProductVariantCreatedEvent parsePayload(Map<String, Object> payload) {
        if (payload == null) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "payload is required");
        }
        UUID productId = parseUuid(payload.get("productId"), false);
        UUID variantId = parseUuid(payload.get("variantId"), true);
        String sku = payload.get("sku") != null ? payload.get("sku").toString() : null;
        UUID sellerId = parseUuid(payload.get("sellerId"), false);
        Object rawStock = payload.get("initialStock") != null ? payload.get("initialStock") : payload.get("stockQuantity");
        int initialStock = parseInitialStock(rawStock);
        UUID warehouseId = parseUuid(payload.get("warehouseId"), false);
        return new CatalogProductVariantCreatedEvent(productId, variantId, sku, sellerId, initialStock, warehouseId);
    }

    private UUID parseUuid(Object raw, boolean required) {
        if (raw == null || raw.toString().isBlank()) {
            if (required) {
                throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "UUID field is required");
            }
            return null;
        }
        try {
            return raw instanceof UUID u ? u : UUID.fromString(raw.toString().trim());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "Invalid UUID: " + raw);
        }
    }

    private int parseInitialStock(Object raw) {
        if (raw == null) {
            return 0;
        }
        if (raw instanceof Number number) {
            return number.intValue();
        }
        try {
            return Integer.parseInt(raw.toString().trim());
        } catch (NumberFormatException ex) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD,
                    "Invalid initialStock: " + raw);
        }
    }

    private String toJson(Map<String, Object> payload) {
        try {
            return objectMapper.writeValueAsString(payload != null ? payload : Map.of());
        } catch (JsonProcessingException ex) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD,
                    "Could not serialize event payload");
        }
    }
}

