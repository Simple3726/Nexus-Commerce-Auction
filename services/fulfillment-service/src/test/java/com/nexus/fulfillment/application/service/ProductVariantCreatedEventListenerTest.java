package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.fulfillment.application.dto.InternalEventRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProductVariantCreatedEventListenerTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    private ProductVariantCreatedEventListener listener;

    @BeforeEach
    void setUp() {
        listener = new ProductVariantCreatedEventListener(jdbcTemplate, new ObjectMapper());
    }

    @Test
    void onEvent_whenVariantCreatedEvent_insertsInventoryStockMovementAndMarksProcessed() {
        UUID eventId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID variantId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID warehouseId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(
                contains("SELECT status FROM inbox_event"),
                eq(String.class),
                eq(eventId)
        )).thenReturn(List.of());
        when(jdbcTemplate.queryForList(
                contains("SELECT warehouse_id FROM warehouse WHERE status = 'ACTIVE'"),
                eq(UUID.class)
        )).thenReturn(List.of(warehouseId));

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType(ProductVariantCreatedEventListener.EVENT_TYPE)
                .sourceService("catalog-service")
                .payload(Map.of(
                        "productId", productId.toString(),
                        "variantId", variantId.toString(),
                        "sku", "NX-SONY-BLK-001",
                        "sellerId", sellerId.toString(),
                        "initialStock", 20
                ))
                .traceId("trace-123")
                .build();

        listener.onEvent(request);

        verify(jdbcTemplate).update(
                contains("INSERT INTO inventory"),
                eq(variantId),
                eq(warehouseId),
                eq(20)
        );
        verify(jdbcTemplate).update(
                contains("INSERT INTO stock_movement"),
                eq(variantId),
                eq(warehouseId),
                eq(ProductVariantCreatedEventListener.MOVEMENT_TYPE_INITIAL_STOCK),
                eq(20),
                eq(20),
                eq(ProductVariantCreatedEventListener.REFERENCE_TYPE_PRODUCT_VARIANT),
                eq(variantId),
                eq("INITIAL_STOCK:" + variantId + ":" + warehouseId),
                eq(sellerId),
                eq("Initial stock for SKU NX-SONY-BLK-001")
        );
        verify(jdbcTemplate).update(
                contains("UPDATE inbox_event"),
                eq(eventId)
        );
    }

    @Test
    void onEvent_whenAlreadyProcessed_isIdempotentAndSkipsInventoryInsert() {
        UUID eventId = UUID.randomUUID();
        when(jdbcTemplate.queryForList(
                contains("SELECT status FROM inbox_event"),
                eq(String.class),
                eq(eventId)
        )).thenReturn(List.of("PROCESSED"));

        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType(ProductVariantCreatedEventListener.EVENT_TYPE)
                .sourceService("catalog-service")
                .payload(Map.of("variantId", UUID.randomUUID().toString(), "initialStock", 10))
                .build();

        listener.onEvent(request);

        verify(jdbcTemplate, never()).update(contains("INSERT INTO inventory"), any(), any(), any());
    }
}

