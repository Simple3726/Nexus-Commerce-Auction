package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.InternalEventRequest;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import com.nexus.fulfillment.infrastructure.client.CatalogInternalClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class InventoryServiceTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @Mock
    private CatalogInternalClient catalogInternalClient;

    private InventoryService inventoryService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        inventoryService = new InventoryService(jdbcTemplate, objectMapper, catalogInternalClient);
    }

    @Test
    @DisplayName("createReservation: successfully reserves available stock for checkout")
    void createReservation_checkout_success() {
        UUID refId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(contains("SELECT reservation_id, status FROM inventory_reservation"), any(Object[].class)))
                .thenReturn(Collections.emptyList());

        Map<String, Object> invRow = Map.of(
                "warehouse_id", whId,
                "quantity_on_hand", 10,
                "quantity_reserved", 0,
                "quantity_unavailable", 0,
                "qty_available", 10
        );
        when(jdbcTemplate.queryForList(contains("SELECT warehouse_id, quantity_on_hand"), any(Object[].class)))
                .thenReturn(List.of(invRow));

        Map<String, Object> request = Map.of(
                "referenceType", "CHECKOUT",
                "referenceId", refId.toString(),
                "idempotencyKey", "test-key-1",
                "items", List.of(Map.of("skuId", skuId.toString(), "quantity", 2))
        );

        Map<String, Object> result = inventoryService.createReservation(request);

        assertThat(result.get("status")).isEqualTo("ACTIVE");
        assertThat(result.get("reservationId")).isNotNull();
        assertThat(result.get("reservation_id")).isNotNull();

        verify(jdbcTemplate).update(contains("UPDATE inventory\nSET quantity_reserved"), eq(2), eq(skuId), eq(whId));
        verify(jdbcTemplate).update(contains("INSERT INTO inventory_reservation"), any(), eq(skuId), eq(whId), eq(2), eq("CHECKOUT"), eq(refId), any(), eq(15));
    }

    @Test
    @DisplayName("createReservation: successfully reserves stock using auction flat format")
    void createReservation_auctionFormat_success() {
        UUID auctionId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(contains("SELECT reservation_id, status FROM inventory_reservation"), any(Object[].class)))
                .thenReturn(Collections.emptyList());

        Map<String, Object> invRow = Map.of(
                "warehouse_id", whId,
                "quantity_on_hand", 5,
                "quantity_reserved", 0,
                "quantity_unavailable", 0,
                "qty_available", 5
        );
        when(jdbcTemplate.queryForList(contains("SELECT warehouse_id, quantity_on_hand"), any(Object[].class)))
                .thenReturn(List.of(invRow));

        Map<String, Object> request = Map.of(
                "sku_id", skuId.toString(),
                "reference_id", auctionId.toString(),
                "reference_type", "AUCTION",
                "quantity", 1,
                "ttl_seconds", 3600
        );

        Map<String, Object> result = inventoryService.createReservation(request);

        assertThat(result.get("status")).isEqualTo("ACTIVE");
        assertThat(result.get("reservationId")).isNotNull();
        assertThat(result.get("reservation_id")).isNotNull();

        verify(jdbcTemplate).update(contains("UPDATE inventory\nSET quantity_reserved"), eq(1), eq(skuId), eq(whId));
        verify(jdbcTemplate).update(contains("INSERT INTO inventory_reservation"), any(), eq(skuId), eq(whId), eq(1), eq("AUCTION"), eq(auctionId), any(), eq(60));
    }

    @Test
    @DisplayName("createReservation: throws INSUFFICIENT_STOCK when available stock is not enough")
    void createReservation_insufficientStock() {
        UUID refId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        when(jdbcTemplate.queryForList(contains("SELECT reservation_id, status FROM inventory_reservation"), any(Object[].class)))
                .thenReturn(Collections.emptyList());

        Map<String, Object> invRow = Map.of(
                "warehouse_id", whId,
                "quantity_on_hand", 1,
                "quantity_reserved", 0,
                "quantity_unavailable", 0,
                "qty_available", 1
        );
        when(jdbcTemplate.queryForList(contains("SELECT warehouse_id, quantity_on_hand"), any(Object[].class)))
                .thenReturn(List.of(invRow));

        Map<String, Object> request = Map.of(
                "referenceType", "CHECKOUT",
                "referenceId", refId.toString(),
                "idempotencyKey", "test-key-2",
                "items", List.of(Map.of("skuId", skuId.toString(), "quantity", 5))
        );

        assertThatThrownBy(() -> inventoryService.createReservation(request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(FulfillmentErrorCode.INSUFFICIENT_STOCK);
    }

    @Test
    @DisplayName("commitReservation: commits reservation, deducts inventory and writes stock_movement")
    void commitReservation_success() {
        UUID resId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();

        Map<String, Object> resRow = Map.of(
                "reservation_id", resId,
                "sku_id", skuId,
                "warehouse_id", whId,
                "quantity", 2,
                "reference_id", orderId,
                "reference_type", "ORDER",
                "quantity_on_hand", 10,
                "quantity_reserved", 2
        );

        when(jdbcTemplate.queryForList(contains("FROM inventory_reservation r"), any(Object[].class)))
                .thenReturn(List.of(resRow));

        Map<String, Object> result = inventoryService.commitReservation(resId.toString(), Map.of("orderId", orderId.toString()));

        assertThat(result.get("status")).isEqualTo("COMMITTED");

        verify(jdbcTemplate).update(contains("UPDATE inventory_reservation\nSET status = 'COMMITTED'"), eq(resId));
        verify(jdbcTemplate).update(contains("UPDATE inventory\nSET quantity_reserved = GREATEST(0, quantity_reserved - ?)"), eq(2), eq(2), eq(skuId), eq(whId));
        verify(jdbcTemplate).update(contains("INSERT INTO stock_movement"), eq(skuId), eq(whId), eq(-2), eq(10), eq(8), eq(orderId), any(), any());
    }

    @Test
    @DisplayName("releaseReservation: releases active reservation and decrements quantity_reserved")
    void releaseReservation_success() {
        UUID resId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        Map<String, Object> resRow = Map.of(
                "reservation_id", resId,
                "sku_id", skuId,
                "warehouse_id", whId,
                "quantity", 3,
                "reference_id", UUID.randomUUID()
        );

        when(jdbcTemplate.queryForList(contains("FROM inventory_reservation r"), any(Object[].class)))
                .thenReturn(List.of(resRow));

        Map<String, Object> result = inventoryService.releaseReservation(resId.toString());

        assertThat(result.get("status")).isEqualTo("RELEASED");

        verify(jdbcTemplate).update(contains("UPDATE inventory_reservation\nSET status = 'RELEASED'"), eq(resId));
        verify(jdbcTemplate).update(contains("UPDATE inventory\nSET quantity_reserved = GREATEST(0, quantity_reserved - ?)"), eq(3), eq(skuId), eq(whId));
    }

    @Test
    @DisplayName("releaseReservation: releases active reservation using body reference_id when identifier is fallback string")
    void releaseReservation_withSecondaryReferenceId_success() {
        UUID auctionId = UUID.randomUUID();
        UUID resId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        Map<String, Object> resRow = Map.of(
                "reservation_id", resId,
                "sku_id", skuId,
                "warehouse_id", whId,
                "quantity", 1,
                "reference_id", auctionId
        );

        when(jdbcTemplate.queryForList(contains("FROM inventory_reservation r"), any(Object[].class)))
                .thenReturn(List.of(resRow));

        Map<String, Object> req = Map.of("reference_id", auctionId.toString(), "reason", "AUCTION_CANCELLED");
        Map<String, Object> result = inventoryService.releaseReservation("RES-AUC-FALLBACK", req);

        assertThat(result.get("status")).isEqualTo("RELEASED");

        verify(jdbcTemplate).update(contains("UPDATE inventory_reservation\nSET status = 'RELEASED'"), eq(resId));
        verify(jdbcTemplate).update(contains("UPDATE inventory\nSET quantity_reserved = GREATEST(0, quantity_reserved - ?)"), eq(1), eq(skuId), eq(whId));
    }

    @Test
    @DisplayName("handleOrderPaidEvent: commits reservation and marks inbox_event as PROCESSED")
    void handleOrderPaidEvent_success() {
        UUID eventId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();

        InternalEventRequest request = new InternalEventRequest();
        request.setEventId(eventId);
        request.setEventType("order.paid.v1");
        request.setSourceService("commerce-service");
        request.setPayload(Map.of("orderId", orderId.toString()));

        when(jdbcTemplate.queryForList(contains("SELECT status FROM inbox_event"), eq(String.class), eq(eventId)))
                .thenReturn(Collections.emptyList());

        inventoryService.handleOrderPaidEvent(request);

        verify(jdbcTemplate).update(contains("INSERT INTO inbox_event"), eq(eventId), eq("order.paid.v1"), eq("commerce-service"), any(), any());
        verify(jdbcTemplate).update(contains("UPDATE inbox_event\nSET status = 'PROCESSED'"), eq(eventId));
    }

    @Test
    @DisplayName("handleOrderCancelledEvent: releases reservation and restores stock if fulfilled")
    void handleOrderCancelledEvent_success() {
        UUID eventId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        InternalEventRequest request = new InternalEventRequest();
        request.setEventId(eventId);
        request.setEventType("order.cancelled.v1");
        request.setSourceService("commerce-service");
        request.setPayload(Map.of("orderId", orderId.toString()));

        when(jdbcTemplate.queryForList(contains("SELECT status FROM inbox_event"), eq(String.class), eq(eventId)))
                .thenReturn(Collections.emptyList());

        when(jdbcTemplate.queryForObject(contains("SELECT count(*) FROM stock_movement WHERE reference_type = 'ORDER' AND reference_id = ? AND movement_type = 'RETURN'"), eq(Integer.class), eq(orderId)))
                .thenReturn(0);

        Map<String, Object> movement = Map.of("sku_id", skuId, "warehouse_id", whId, "quantity", 2);
        when(jdbcTemplate.queryForList(contains("SELECT sku_id, warehouse_id, ABS(quantity) AS quantity"), eq(orderId)))
                .thenReturn(List.of(movement));

        when(jdbcTemplate.queryForList(contains("SELECT quantity_on_hand FROM inventory"), eq(Integer.class), eq(skuId), eq(whId)))
                .thenReturn(List.of(5));

        inventoryService.handleOrderCancelledEvent(request);

        verify(jdbcTemplate).update(contains("UPDATE inventory\nSET quantity_on_hand = quantity_on_hand + ?"), eq(2), eq(skuId), eq(whId));
        verify(jdbcTemplate).update(contains("UPDATE inbox_event\nSET status = 'PROCESSED'"), eq(eventId));
    }

    @Test
    @DisplayName("handleAuctionCancelledEvent: releases active reservation for cancelled auction")
    void handleAuctionCancelledEvent_success() {
        UUID eventId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        UUID resId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        InternalEventRequest request = new InternalEventRequest();
        request.setEventId(eventId);
        request.setEventType("auction.cancelled.v1");
        request.setSourceService("auction-service");
        request.setPayload(Map.of(
                "auctionId", auctionId.toString(),
                "reservationId", resId.toString(),
                "cancelReason", "SELLER_REQUEST"
        ));

        when(jdbcTemplate.queryForList(contains("SELECT status FROM inbox_event"), eq(String.class), eq(eventId)))
                .thenReturn(Collections.emptyList());

        Map<String, Object> resRow = Map.of(
                "reservation_id", resId,
                "sku_id", skuId,
                "warehouse_id", whId,
                "quantity", 1,
                "reference_id", auctionId
        );
        when(jdbcTemplate.queryForList(contains("FROM inventory_reservation r"), any(Object[].class)))
                .thenReturn(List.of(resRow));

        inventoryService.handleAuctionCancelledEvent(request);

        verify(jdbcTemplate).update(contains("UPDATE inventory_reservation\nSET status = 'RELEASED'"), eq(resId));
        verify(jdbcTemplate).update(contains("UPDATE inventory\nSET quantity_reserved = GREATEST(0, quantity_reserved - ?)"), eq(1), eq(skuId), eq(whId));
        verify(jdbcTemplate).update(contains("UPDATE inbox_event\nSET status = 'PROCESSED'"), eq(eventId));
    }

    @Test
    @DisplayName("handleAuctionFailedEvent: releases active reservation for failed auction")
    void handleAuctionFailedEvent_success() {
        UUID eventId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        UUID resId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        InternalEventRequest request = new InternalEventRequest();
        request.setEventId(eventId);
        request.setEventType("auction.failed.v1");
        request.setSourceService("auction-service");
        request.setPayload(Map.of(
                "auctionId", auctionId.toString(),
                "reservationId", resId.toString()
        ));

        when(jdbcTemplate.queryForList(contains("SELECT status FROM inbox_event"), eq(String.class), eq(eventId)))
                .thenReturn(Collections.emptyList());

        Map<String, Object> resRow = Map.of(
                "reservation_id", resId,
                "sku_id", skuId,
                "warehouse_id", whId,
                "quantity", 1,
                "reference_id", auctionId
        );
        when(jdbcTemplate.queryForList(contains("FROM inventory_reservation r"), any(Object[].class)))
                .thenReturn(List.of(resRow));

        inventoryService.handleAuctionFailedEvent(request);

        verify(jdbcTemplate).update(contains("UPDATE inventory_reservation\nSET status = 'RELEASED'"), eq(resId));
        verify(jdbcTemplate).update(contains("UPDATE inbox_event\nSET status = 'PROCESSED'"), eq(eventId));
    }

    @Test
    @DisplayName("handleAuctionPaymentTimeoutEvent: releases reservation when winner payment times out")
    void handleAuctionPaymentTimeoutEvent_success() {
        UUID eventId = UUID.randomUUID();
        UUID auctionId = UUID.randomUUID();
        UUID resId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        InternalEventRequest request = new InternalEventRequest();
        request.setEventId(eventId);
        request.setEventType("auction.payment.timeout.v1");
        request.setSourceService("auction-service");
        request.setPayload(Map.of(
                "auctionId", auctionId.toString(),
                "reservationId", resId.toString()
        ));

        when(jdbcTemplate.queryForList(contains("SELECT status FROM inbox_event"), eq(String.class), eq(eventId)))
                .thenReturn(Collections.emptyList());

        Map<String, Object> resRow = Map.of(
                "reservation_id", resId,
                "sku_id", skuId,
                "warehouse_id", whId,
                "quantity", 1,
                "reference_id", auctionId
        );
        when(jdbcTemplate.queryForList(contains("FROM inventory_reservation r"), any(Object[].class)))
                .thenReturn(List.of(resRow));

        inventoryService.handleAuctionPaymentTimeoutEvent(request);

        verify(jdbcTemplate).update(contains("UPDATE inventory_reservation\nSET status = 'RELEASED'"), eq(resId));
        verify(jdbcTemplate).update(contains("UPDATE inbox_event\nSET status = 'PROCESSED'"), eq(eventId));
    }

    @Test
    @DisplayName("releaseExpiredReservations: auto-releases reservations past expires_at")
    void releaseExpiredReservations_success() {
        UUID resId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID whId = UUID.randomUUID();

        Map<String, Object> expiredRow = Map.of(
                "reservation_id", resId,
                "sku_id", skuId,
                "warehouse_id", whId,
                "quantity", 4,
                "reference_type", "CHECKOUT",
                "reference_id", UUID.randomUUID()
        );

        when(jdbcTemplate.queryForList(contains("WHERE r.status = 'ACTIVE' AND r.expires_at <= CURRENT_TIMESTAMP"), any(Object[].class)))
                .thenReturn(List.of(expiredRow));

        int count = inventoryService.releaseExpiredReservations(50);

        assertThat(count).isEqualTo(1);
        verify(jdbcTemplate).update(contains("UPDATE inventory_reservation\nSET status = 'EXPIRED'"), eq(resId));
        verify(jdbcTemplate).update(contains("UPDATE inventory\nSET quantity_reserved = GREATEST(0, quantity_reserved - ?)"), eq(4), eq(skuId), eq(whId));
    }
}
