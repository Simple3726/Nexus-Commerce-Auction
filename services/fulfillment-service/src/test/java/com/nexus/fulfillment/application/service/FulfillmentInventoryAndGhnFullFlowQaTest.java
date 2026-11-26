package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.nexus.fulfillment.application.dto.InternalEventRequest;
import com.nexus.fulfillment.application.dto.ShippingDtos.Address;
import com.nexus.fulfillment.application.dto.ShippingDtos.CarrierQuote;
import com.nexus.fulfillment.application.dto.ShippingDtos.CreateShipmentRequest;
import com.nexus.fulfillment.application.dto.ShippingDtos.Item;
import com.nexus.fulfillment.application.dto.ShippingDtos.QuoteRequest;
import com.nexus.fulfillment.application.dto.ShippingDtos.ShipmentView;
import com.nexus.fulfillment.infrastructure.client.CatalogInternalClient;
import com.nexus.fulfillment.infrastructure.ghn.GhnClient;
import com.nexus.fulfillment.infrastructure.ghn.GhnProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * [SCRUM-193] Full-Flow QA Suite for fulfillment-service:
 * 1. Inventory Reserve -> Synchronous Commit (checkoutId/auctionId) -> Async
 * 
 * 
 * 
 * 
 * 
 * 
 * 
 * order.paid.v1 replay without double deduction or locked-stock leak.
 * 
 * 
 * 
 * 2. Defense-in-depth guard: Direct deduction followed by reservation commi
 * 
 * clears quantity_reserved without deducting quantity_on_hand twice.
 * 
 * 3. Order cancellation (unpaid release & paid stock restoration) + expired
 * reservation auto-release without leaking quantity_reserved.
 * 4. GHN Shipping Quote -> Create GHN Waybill -> GHN Webhook lifecycle (picking
 * -> duplicate -> stale out-of-order -> delivering -> delivered).
 */
class FulfillmentInventoryAndGhnFullFlowQaTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private StatefulFulfillmentJdbcTemplate jdbc;
    private CatalogInternalClient catalogInternalClient;
    private InventoryService inventoryService;

    private GhnClient ghnClient;
    private CommerceOrderNotifier commerceOrderNotifier;
    private ShippingQuoteService shippingQuoteService;ate ShipmentService shipmentService;

    @BeforeEach
    void setUp() {jdbc = new StatefulFulfillmentJdbcTemplate();
        catalogInternalClient = mock(CatalogInternalClient.class);
        inventoryService = new InventoryService(jdbc, objectMapper, catalogInternalClient);
ghnClient = mock(GhnClient.class);
        commerceOrderNotifier = mock(CommerceOrderNotifier.class);
        GhnPayloadFactory payloadFactory = new GhnPayloadFactory(
                new GhnProperties(null, "test-token", 190001L, 0, 0, 0, null, null, null, null));
        GhnAddressValidator addressValidator = new GhnAddressValidator(ghnClient);
        shippingQuoteService = new ShippingQuoteService(ghnClient, payloadFactory, addressValidator, null, "ENFORCE");
        shipmentService = new ShipmentService(jdbc, ghnClient, payloadFactory, addressValidator, commerceOrderNotifier);
    }

    @Test
    @DisplayName("Scope 5 + Bug 2: CART Checkout reserve -> sync commit(checkoutId) -> async order.paid.v1 deducts stock ONCE and leaves 0 reserved")
    void cartCheckoutLifecycle_syncCommitAndAsyncOrderPaid_deductsOnceAndLeavesZeroReserved() {
        UUID warehouseId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
jdbc.seedInventory(skuId, warehouseId, 10, 0);
        jdbc.seedCommerceOrderItem(orderId, skuId, 3);
// 1. Reserve 3 units for CHECKOUT
        Map<String, Object> reserveResp = inventoryService.createReservation(Map.of(
                "referenceType", "CHECKOUT",        "referenceId", checkoutId.toString(),
                "idempotencyKey", "res-chk-" + checkoutId,
        // 
                "items", List.of(Map.of("skuId", skuId.toString(), "quantity", 3))));
        assertThat(reserveResp.get("status")).isEqualTo("ACTIVE");
        // 
        assertThat(jdbc.getInventory(skuId).onHand).isEqualTo(10);
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(3);
        // 

        // 2. Synchronous commit during payment webhook / wallet payment using
        // checkoutId
        inventoryService.commitReservation(checkoutId.toString(), Map.of("orderId", orderId.toString()));
        assertThat(jdbc.getInventory(skuId).onHand).isEqualTo(7);
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(0);
        verify(catalogInternalClient, times(1)).adjustStock(skuId, -3);
// 3. Async order.paid.v1 arrives from Outbox Relay + replayed a second time
        UUID paidEventId = UUID.randomUUID();
        InternalEventRequest paidEvent = new InternpaidEvent.setEventId(paidEventId);
        paidEvent.setEventType("order.paid.v1");
        paidEvent.setSourceService("commerce-servicpaidEvent.setPayload(Map.of(
                "orderId", orderId.toString(),
                "checkoutId", checkoutId.toString()));

        inventoryService.handleOrderPaidEvent(paidEvent);
        inventoryService.handleOrderPaidEvent(paidEvent); // duplicate delivery

        assertThat(jdbc.getInventory(skuId).onHand).isEqualTo(7);
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(0);
        verify(catalogInternalClient, times(1)).adjustStock(skuId, -3);
    }

    @Test
    @DisplayName("Bug 2 Defense-in-Depth: Even if commitReservation(null, orderId) fell back to direct deduction first, subsequent commit(checkoutId) clears reserved without double-deducting on_hand")
    void defenseInDepth_directDeductionBeforeReservationCommit_neverDoubleDeductsStockOnHand() {
        UUID warehouseId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        UUID checkoutId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();

        jdbc.seedInventory(skuId, warehouseId, 10, 0);
        jdbc.seedCommerceOrderItem(orderId, skuId, 2);
        inventoryService.createReservation(Map.of(        "referenceType", "CHECKOUT",
                "referenceId", checkoutId.toString(),        "idempotencyKey", "res-legacy-" + checkoutId,
                "items", List.of(Map.of("skuId", skuId.toString(), "quantity", 2))));
        // 
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(2);
        // 

        // 
        // 
        // Simulate legacy caller passing null identifier -> deducts on_hand directly
        // (10 -> 8) while reservation is still ACTIVE
        // 
        inventoryService.commitReservation(null, Map.of("orderId", orderId.toString()));
        assertThat(jdbc.getInventory(skuId).onHand).isEqualTo(8);
        // 
// Now order.paid.v1 arrives with checkoutId -> must commit ACTIVE reservation &
        // clear reserved (2 -> 0) WITHOUT deducting on_hand again!
        InternalEventRequest paidEvent = new InternpaidEvent.setEventId(UUID.randomUUID());
        paidEvent.setEventType("order.paid.v1");
        paidEvent.setSourceService("commerce-servicpaidEvent.setPayload(Map.of(
                "orderId", orderId.toString(),
                "checkoutId", checkoutId.toString()));
        inventoryService.handleOrderPaidEvent(paidEvent);

        assertThat(jdbc.getInventory(skuId).onHand).isEqualTo(8);
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(0);
        verify(catalogInternalClient, times(1)).adjustStock(skuId, -2);
    }

    @Test
    @DisplayName("Scope 5: Unpaid cancellation, paid order cancellation stock restore, and timeout expiry release leave zero leaked quantity_reserved")
    void cancellationAndTimeoutRelease_releasesReservedAndRestoresCommittedStockIdempotently() {
        UUID warehouseId = UUID.randomUUID();
        UUID skuId = UUID.randomUUID();
        jdbc.seedInventory(skuId, warehouseId, 20, 0);

        // 1. Unpaid order cancelled -> releases reserved (4 -> 0), keeps on_hand = 20
        UUID unpaidCheckoutId = UUID.randomUUID();UUID unpaidOrderId = UUID.randomUUID();
        inventoryService.createReservation(Map.of(        "referenceType", "CHECKOUT",
                "referenceId", unpaidCheckoutId.toString(),        "idempotencyKey", "res-unpaid",
                "items", List.of(Map.of("skuId", skuId.toString(), "quantity", 4))));
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(4);

        InternalEventRequest unpaidCancel = new InternalEventRequest();
        unpaidCancel.setEventId(UUID.randomUUID());
        unpaidCancel.setEventType("order.cancelled.v1");
        unpaidCancel.setSourceService("commerce-service");
        unpaidCancel.setPayload(Map.of(
                "orderId", unpaidOrderId.toStri        "checkoutId", unpaidCheckoutId.        "cancelledByRole", "BUYER",        "reasonCode", "BUYER_CANCELLED"));
        inventoryService.handleOrderCancelledEvent(unpaidCancel);
        assertThat(jdbc.getInventory(skuId).onHand).isEqualTo(20);
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(0);

        // 2. Paid order cancelled by Seller/Admin -> commits (20 -> 17), then restores
        // 
        // 
        // 
        // back to 20 idempotently
        UUID paidCheckoutId = UUID.randomUUID();
        UUID paidOrderId = UUID.randomUUID();
        inventoryService.createReservation(Map.of(
                "referenceType", "CHECKOUT",        "referenceId", paidCheckoutId.toString(),        "idempotencyKey", "res-paid-cancel",        "items", List.of(Map.of("skuId", skuId.toString(), "quantity", 3))));
        inventoryService.commitReservation(paidCheckoutId.toString(), Map.of("orderId", paidOrderId.toString()));
        assertThat(jdbc.getInventory(skuId).onHand).isEqualTo(17);
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(0);

        InternalEventRequest sellerCancel = new InternalEventRequest();
        sellerCancel.setEventId(UUID.randomUUID());
        sellerCancel.setEventType("order.cancelled.v1");
        sellerCancel.setSourceService("commerce-service");
        sellerCancel.setPayload(Map.of(
                "orderId", paidOrderId.toString(),
                "checkoutId", paidCheckoutId.toString(),
                "cancelledByRole", "SELLER",
                "reasonCode", "SELLER_CANCELLED"InternalEventRequest duplicateCancelEvent = new InternalEventRequest();
        duplicateCancelEvent.setEventId(UUID.randomUUID());
        duplicateCancelEvent.setEventType("order.cancelled.v1");
        duplicateCancelEvent.setSourceService("commerce-service");
        duplicateCancelEvent.setPayload(sellerCancel.getPayload());
        inventoryService.handleOrderCancelledEvent(duplicateCancelEvent);

        assertThat(jdbc.getInventory(skuId).onHand).isEqualTo(20);
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(0);
        verify(catalogInternalClient, times(1)).adjustStock(skuId, 3);

        // 3. Reservation expiration worker -> releases expired ACTIVE reservation
        // automatically
        // 
        // 
        // 
        UUID expiredAuctionId = UUID.randomUUID();
        inventoryService.createReservation(Map.of(
                "sku_id", skuId.toString(),
                "reference_id", expiredAuctionId.toString(),
                "reference_type", "AUCTION",
                "quantity", 1,
                "ttl_seconds", 60
        int releasedCount = inventoryService.releaseExpiredReservations(50);
        assertThat(releasedCount).isEqualTo(1);
        assertThat(jdbc.getInventory(skuId).reserved).isEqualTo(0);
        assertThat(jdbc.getInventory(skuId).onHand).isEqualTo(20);
    }

    @Test
    @DisplayName("Scope 5: GHN Shipping Quote -> Create Waybill -> Webhook progression (picking -> duplicate -> delivering -> stale -> delivered)")
    void ghnFullFlow_quoteCreateAndWebhookLifecycle_progressesForwardOnlyAndNotifiesCommerce() {
        when(ghnClient.getProvinces()).thenReturn(ghnUnit(202, "Hồ Chí Minh"));
        when(ghnClient.getWardsByProvince(202)).thenReturn(ghnUnit(20101, "Phường Sài Gòn"));

        ObjectNode previewResp = objectMapper.createObjectNode();
        previewResp.putObject("data")
                .put("total_fee", 32000L)
                .put("expected_delivery_time", "2026-11-28T10:00:00Z");
        when(ghnClient.preview(anyMap())).thenReturn(previewResp);

        ObjectNode createResp = objectMapper.createObjectNode();
        createResp.putObject("data")
                .put("order_code", "GHN-QA-9001")
                .put("total_fee", 32000L)
                .put("expected_delivery_time", "2026-11-28T10:00:00Z");
        when(ghnClient.createOrder(anyMap())).thenReturn(createResp);

        Address receiver = new Address(
                "Tran Thi Buyer", "0909123456", "88 Dong Khoi", "Phường Sài Gòn", "Hồ Chí Minh", "Vietnam");
        List<Item> items = List.of(new Item(        UUID.randomUUID(), UUID.randomUUID(), "iPad Air M2", "SKU-IPAD", 1, new BigDecimal("14500000")));
// 1. Calculate GHN quoteList<CarrierQuote> quotes = shippingQuoteService.quote(new QuoteRequest(
                "WH_001", receiver, items, new BigDecimal("14500000")));assertThat(quotes).hasSize(1);assertThat(quotes.get(0).carrierCode()).isEqualTo("GHN");
        assertThat(quotes.get(0).fee()).isEqualByComparingTo("32000")
        // 2. Create GHN waybill after Seller confirms orderUUID orderId = UUID.randomUUID();
        CreateShipmentRequest createReq = new CreateShipmentRequest(        orderId, "ORD-20261125-QA01", "WH_001", receiver, items, "2",
                BigDecimal.ZERO, new BigDecimal("14500000"), "Fragile", 800, 25, 20, 8);
        ShipmentView created = shipmentService.create(createReq);
        assertThat(created.trackingNumber()).isEqualTo("GHN-QA-9001")assertThat(created.status()).isEqualTo("CREATED");
        verify(commerceOrderNotifier).notifyShipment(eq(orderId), eq("PROCESSING"), eq        any());

        // Idempotent re-call to create for the same orderId returns existing waybill
        // without calling GHN again
        ShipmentView createdAgain = shipmentService.create(createReq);        
        assertThat(createdAgain.shipmentId()).isEqualTo(created.shipmentId());
        verify(ghnClient, times(1)).createOrder(anyMap());
        // 
        
        // 3. GHN Webhook: picking -> duplicate picking -> delivering -> stale storing
        // -> delivered
        // 
        ObjectNode pickingEvt = ghnWebhook("GHN-QA-9001", "picking", "2026-11-26T08:00:00Z", "Shipper đang lấy hàng")
                
        assertThat(shipmentService.handleWebhook(pickingEvt)).isTrue();
        // 
        // 
        assertThat(shipmentService.getByOrder(orderId).status()).isEqualTo("PICKING");

        // 
        // Duplicate webhook (same OrderCode + Type + Time) -> idempotently ignored
        assertThat(shipmentService.handleWebhook(pickingEvt)).isTrue();
        // 
        verify(commerceOrderNotifier, times(1)).notifyShipment(eq(orderId), eq("PROCESSING"), eq("PICKING"),
                eq("GHN-QA-9001"), any());

                
        // Delivering -> moves shipment to OUT_FOR_DELIVERY & order to SHIPPED
                
        assertThat(shipmentService.handleWebhook(
                
                ghnWebhook("GHN-QA-9001", "delivering", "2026-11-27T09:00:00Z", "Đang giao hàng"))).isTrue();
        assertThat(shipmentService.getByOrder(orderId).status()).isEqualTo("OUT_FOR_DELIVERY");verify(commerceOrderNotifier).notifyShipment(eq(orderId), eq("SHIPPED"), eq("OUT_FOR_DELIVERY"),
                eq("GHN-QA-9001"), any());
                // Out-of-order stale webhook (storing -> IN_TRANSIT, lower rank than
                
        // OUT_FOR_DELIVERY) -> never moves backwards!
                
        // 
        // 
        // 
        assertThat(shipmentService.handleWebhook(
                ghnWebhook("GHN-QA-9001", "storing", "2026-11-26T20:00:00Z", "Nhập kho trung chuyển")// Delivered -> moves shipment to DELIVERED & notifies commerce DELIVERED
        assertThat(shipmentService.handleWebhook(
                ghnWebhook("GHN-QA-9001", "delivered", "2026-11-27T15:30:00Z", "Giao hàng thành công"))).isTrue();
        ShipmentView finalView = shipmentService.getByOrder(orderId);assertThat(finalView.status()).isEqualTo("DELIVERED");
        assertThat(finalView.deliveredAt()).isNotNull();verify(commerceOrderNotifier).notifyShipment(eq(orderId), eq("DELIVERED"), eq("DELIVERED"), eq("GHN-QA-9001"),
                any());
                

                
    private ObjectNode ghnUnit(long id, String name) {
                
        ObjectNode root = objectMapper.createObjectNode();
        root.putArray("data").addObject().put("_id", id).put("name", name).put("status", 1);
        return root;
    }

    private ObjectNode ghnWebhook(String orderCode, String status, String time, String description) {
        ObjectNode node = objectMapper.createObjectNode();
        node.put("OrderCode", orderCode);
        node.put("Type", "switch_status");
        node.put("Status", status);
        node.put("Time", time);
        node.put("Description", description);
        node.put("Warehouse", "Bưu cục Quận 1");
        return node;
    }

    // ------------------------------------------------------------------ stateful
    // JDBC harness for InventoryService & ShipmentService
    // 
    // 
    // 

    private static final class StatefulFulfillmentJdbcTemplate extends JdbcTemplate {
        static final class InvState {
            final UUID skuId;
            final UUID warehouseId;
            int onHand;
            int reserved;

            InvState(UUID skuId, UUID warehouseId, int onHand, int reserved) {
                this.skuId = skuId;
                this.warehouseId = warehouseId;
                this.onHand = onHand;
                this.reserved = reserved;
            }
        }

        private record ReservationState(
                UUID reservationId, UUID skuId, UUID warehouseId, int quantity,
                String referenceType, UUID referenceId, String idempotencyKey,
                String status, Instant expiresAt                idempotencyKey, newStatus, expiresAt);
                        
                        
                        
            }

            ReservationState expired() {
                return new ReservationState(reservationId, skuId, warehouseId, quantity, referenceType, referenceId,
                        
                        
                        
                        idempotencyKey, status, Instant.now().minusSeconds(60));
            }
                
        
        }
                
        

                
        
        private record MovementState(UUID skuId, UUID warehouseId, String movementType, int quantity,
                String referenceType, UUID referenceId, String idempotencyKey) {
        }

        private static final class ShipmentState {
            final UUID shipmentId;
            final UUID orderId;
                    
            final String trackingNumber;
            String status;
            final BigDecimal shippingFee;
                    
            final Timestamp estimatedDeliveryAt;
            Timestamp shippedAt;
            Timestamp deliveredAt;
                    
            final Timestamp createdAt = Timestamp.from(Instant.now());

                
        
            ShipmentState(UUID shipmentId, UUID orderId, String trackingNumber, String status, BigDecimal shippingFee,
                    Timestamp estimatedDeliveryAt) {
                this.shipmentId = shipmentId;
                this.orderId = orderId;
                
        
                this.trackingNumber = trackingNumber;
                this.status = status;
                this.shippingFee = shippingFee;
                this.estimatedDeliveryAt = estimatedDeliveryAt;
                
        
            }
        }

        private record TrackingState(UUID shipmentId, String eventId, String externalStatus, String internalStatus,
                String location, String description, Timestamp occurredAt) {
        }

        private final Map<UUID, InvState> inventoryBySku = new LinkedHashMap<>();
        private final Map<UUID, ReservationState> reservations = new LinkedHashMap<>();
        private final List<MovementState> movements = new ArrayList<>();
        private final Map<UUID, String> inboxEvents = new HashMap<>();
        private final Map<UUID, List<Map<String, Object>>> commerceOrderItems = new HashMap<>();
        private final Map<UUID, ShipmentState> shipments = new LinkedHashMap<>();
        private final List<TrackingState> trackingEvents = new ArrayList<>();

        private final UUID defaultWarehouseUuid = UUID.randomUUID();
        private final UUID ghnCarrierUuid = UUID.randomUUID();
        private final UUID ghnServiceUuid = UUID.randomUUID();

        void seedInventory(UUID skuId, UUID warehouseId, int onHand, int reserved) {
            inventoryBySku.put(skuId, new InvState(skuId, warehouseId, onHand, reserved));
        }

        void seedCommerceOrderItem(UUID orderId, UUID skuId, int quantity) {
            commerceOrderItems.computeIfAbsent(orderId, k -> new ArrayList<>())
                    .add(Map.of("sku_id", skuId, "quantity", quantity));
        }

        InvState getInventory(UUID skuId) {
            return inventoryBySku.get(skuId);
        }

        void expireAllActiveReservations() {
            for (Map.Entry<UUID, ReservationState> e : new ArrayList<>(reservations.entrySet())) {
                if ("ACTIVE".equals(e.getValue().status())) {
                    reservations.put(e.getKey(), e.getValue().expired());
                }
            }
        }

                    
        @Override
        public List<Map<String, Object>> queryForList(String sql, Object... args) throws DataAccessException {
            String norm = sql.replaceAll("\\s+", " ").trim().toLowerCase();

            if (norm.contains("select reservation_id, status from inventory_reservation")) {
                String idemp = (
                    tring) args[0];UUID refId = (UUID) args[1];
                String refType = (String) args[2];
                return reservations.values().stream()
                        .filter(r -> Objects.equals(idemp, r.idempotencyKey())
                                || (Objects.equals(refId, r.referenceId()) && Objects.equals(refType, r.referenceType())
                                
                           && "ACTIVE".equal
                        (        .map(r -> Map.<String, Object>of("reservation_id", r.reservationId(), "status", r.status()))
                        .toList();
            }

            if (norm.contains("from inventory") && 
                            orm.contains("qty_available")) {
                UUID skuId = (UUID) args[0];
                InvState inv = inventoryBySk
                        .if (inv == null)
                    return List.of();
                int avail = inv.onHand - inv.reserved;
                return List.of(Map.of(
                        "warehouse_id", inv.warehou
                            eId,
                        "quantity_on_hand", inv.onHand,
                        "quantity_reserved",
                        inv.reserved,
                        "quantity_unavailable", 0,
                        "qty_available", avail));
            }

                            
            if (norm.contains("from inventory_reservation r") && norm.contains("join inventory i")) {
                Set<UUID> targets = new java.util.HashSet<>();
                for (Object a : args) {
                    if (a instanceof UUID u)
                        targets.add(u);
                }
                List<Map<String, Object>> out = new ArrayList<>();
                for (ReservationState r : reservations.values()) {
                    if ("ACTIVE".equals(r.status())
                            && (targets.contains(r.reservationId()) || targets.contains(r.referenceId()))) {
                        InvState inv = inventoryBySku.get(r.skuId());
                        Map<String, Object> row = new LinkedHashMap<>();
                        row.put("reservation_id", r.reservationId());
                        row.put("sku_id", r.skuId());
                        row.put("warehouse_id", r.warehouseId());
                        row.put("quantity", r.quantity());
                        row.put("reference_id", r.referenceId());
                        row.put("reference_type", r.referenceType());
                        row.put("quantity_on_hand", inv.onHand);
                        row.put("quantity_reserved", inv.reserved);
                        out.add(row);
                    }
                }
                        
                return out;
            }

                                
            if (norm.contains("from inventory_reservation r") && norm.contains("expires_at <= current_timestamp")) {
                Instant now = Instant.now();
                int limit = ((Number) args[0]).intValue();
                return reservations.values().stream()
                        .filter(r -> "ACTIVE
                        .equals(r.status()) && !r.expiresAt().isAfter(now))
                        .limit(limit)
                        .map(r -> {
                            Map<String, Object> m = new LinkedHa
                                hMap<>();
                            m.put("reservation_id", r.reservationId());
                            m.put("sku_id", r.skuId());
                            m.put("warehouse_id", r.warehouseId());
                            m.put("quantity", r.quantity());
                            m.put("reference
                        type", r.referenceType());
                            m.put("reference_id", r.referenceId());
                            return m;
                        })
                    
                                
                        .toList();
            }
                        
                                
                                tains("from inventory_reservati
                                > targets = new java.util.HashSetfor (Object a : args) {
                    if (a instanceof UUID u)
                        targets.add(u);
                }
                    
                return reservations.values().stream()
                        .filter(r -> "ACTIVE".equals(r.status())
                                
                                && (targets.co
                                
                        tains(r.reservati
                                .map(r -> {
                                    Map<String, Object> m = new
                                    m.put("reservation_id", r.res            m.put("sku_id", r.skuId());
                            m.put("warehouse_id", r.warehouseId());
                            m.put("quantity", r.quantity());
                            m.
                    put("reference_id", r.referenceId());
                            m.put("reference_type", r.referenceType());
                            return m;
                                
                        })
                                
                        
                                .toList();
                                
                                norm.contains("from commerce_svc.order_item")) {
                UUID orderId = (UUID) args[0];
                return commerceOrderItems.getOrDefault(orderId, List.of());
            }

            if (norm.contains(
                    "select warehouse_id, quantity_on_hand, quantity_reserved from inventory where sku_id = ?")) {
                                
                UUID skuId = (UUID) args[0];
                                
                InvState inv = inventoryBySku.get(skuId);
                return inv == null ? List.of()
                        : List.of(Map.of(
                                "warehouse_id", inv.warehouseId,
                                "quantity_on_hand", inv.onHand,
                                "quantity_reserved", inv.reserved));
            }

            if (norm.contains("select sku_id, warehouse_id, abs(quantity) as quantity from stock_movement")) {
                UUID orderId = (UUID) args[0];
                return movements.stream()
                        .filter(m -> "ORDER".equals(m.referenceType()) && Objects.equals(orderId, m.referenceId())
                                && "ORDER_FULFILLMENT".equals(m.move
                    entType()))
                        .map(m -> Map.<String, Object>of("sku_id", m.skuId(), "warehouse_id", m.warehouseId(),
                                "quantity", Math.abs(m.quantity())))
                        .toList();
                                
            }

            return Collections.emptyList();
        }

        @Override
        @SuppressWarnings("unchecked")
                                
        public <T> List<T> queryForList(String sql, Class<T> elementType, Object... args) throws DataAccessException {
            String norm = sql.replaceAll("\\s+", " ").trim().toLowerCase();
            if (norm.contains("select status from inbox_event")) {
                    
                
                UUID eventId = (UUID) args[0];
                
                String st = inboxEvents.get(eventId);
                
                return st == null ? List.of() : List.of((T) st);
                                
            }
            if (norm.contains("select quantity_on_hand from inventory")) {
                UUID skuId = (UUID) args[0];
                InvState inv = inventoryBySku.get(skuId);
                return inv == null ? List.of() : List.of((T) Integer.valueOf(inv.onHand));
            }
            return List.of();
                                
        }

        @Override
                    
                
        @SuppressWarnings("unchecked")
                
        public <T> T queryForObject(String sql, Class<T> requiredType, Object...
                args) throws DataAccessException {
            String norm = sql.replaceAll("\\s+", " ").trim().toLowerCase();
                                
            if (norm.contains("select count(*) from stock_movement") && norm.contains("and sku_id = ?")) {
                UUID orderId = (UUID) args[0];
                UUID skuId = (UUID) args[1];
                int cnt = (int) movements.stream()
                        .filter(m -> "ORDER".equals(m.referenceType())
                                && Objects.equals(orderId, m.referenceId())
                                && "ORDER_FULFILLMENT".equals(m.movementType())
                                
                                && Objects.equals(skuId, m.skuId()))
                        .count();
                return (T) Integer.valueOf(cnt);
            }
                
            if (norm.contains("select count(*) from stock_moveme
                t")
                    && norm.contains("movement_type = 'order_fulfillment'")) {
                
                UUID orderId = (UUID) args[0];
                int cnt = (int) movements.stream()
                        .filter(m -> "ORDER".equals(m.referenceType()) && Objects.equals(orderId, m.referenceId())
                                && "ORDER_FULFILLMENT".equals(m.movementType()))
                        .count();
                return (T) Integer.valueOf(cnt);
            }
            if (norm.contains("select count(*) from stock_movement") && norm.contains("movement_type = 'return'")) {
                UUID orderId = (UUID) args[0];
                int cnt = (int) movements.stream()
                        .filter(m -> "ORDER".equals(m.referenceType()) && Objects.equals(orderId, m.referenceId())
                                && "RETURN".equals(m.movementType()))
                        .count();
                return (T) Integer.valueOf(cnt);
            }
            if (norm.contains("select warehouse_id from warehouse"))
                return (T) defaultWarehouseUuid;
            if (norm.contains("select carrier_id from carrier"))
                return (T) ghnCarrierUuid;
            if (norm.contains("select carrier_service_id from carrier_service"))
                return (T) ghnServiceUuid;
            if (norm.contains("select shipment_status from shipment where shipment_id = ?")) {
                UUID shipmentId = (UUID) args[0];
                return (T) shipments.get(shipmentId).status;
            }
            return null;
        }

        @Override
        public Map<String, Object> queryForMap(String sql, Object... args) throws DataAccessException {
            UUID shipmentId = (UUID) args[0];
            ShipmentState s = shipments.get(shipmentId);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("shipment_status", s.status);
            m.put("shipping_fee", s.shippingFee);
            m.put("estimated_delivery_at", s.estimatedDeliveryAt);
            m.put("shipped_at", s.shippedAt);
            m.put("delivered_at", s.deliveredAt);
            m.put("carrier_code", "GHN");
            return m;
        }

        @Override
        public <T> List<T> query(String sql, RowMapper<T> rowMapper, Object... args) throws DataAccessException {
            String norm = sql.replaceAll("\\s+", " ").trim().toLowerCase();
            try {
                if (norm.contains("from shipment_tracking where shipment_id = ?")) {
                    UUID shipmentId = (UUID) args[0];
                    List<TrackingState> matches = trackingEvents.stream()
                            .filter(t -> Objects.equals(shipmentId, t.shipmentId()))
                            .toList();
                    List<T> result = new ArrayList<>();
                    for (int i = 0; i < matches.size(); i++) {
                        TrackingState t = matches.get(i);
                        ResultSet rs = mock(ResultSet.class);
                        when(rs.getString(1)).thenReturn(t.externalStatus());
                        when(rs.getString(2)).thenReturn(t.internalStatus());
                        when(rs.getString(3)).thenReturn(t.description());
                        when(rs.getString(4)).thenReturn(t.location());
                        when(rs.getTimestamp(5)).thenReturn(t.occurredAt());
                        result.add(rowMapper.mapRow(rs, i));
                    }
                    return result;}
                if (norm.contains("from shipment where")) {
                    List<ShipmentState> matches = new ArrayList<>();
                    if (norm.contains("where order_id = ? and shipment_status <> 'cancelled'")) {
                        UUID orderId = (UUID) args[0];
                        shipments.values().stream()
                                .filter(s -> Objects.equals(orderId, s.orderId) && !"CANCELLED".equals(s.status))
                                .findFirst().ifPresent(matches::add);
                    } else if (norm.contains("where order_id = ? order by created_at desc")) {
                        UUID orderId = (UUID) args[0];
                        shipments.values().stream()
                                .filter(s -> Objects.equals(orderId, s.orderId))
                                .findFirst().ifPresent(matches::add);
                    } else if (norm.contains("where tracking_number = ?")) {
                        String tracking = (String) args[0];
                        shipments.values().stream()
                                .filter(s -> Objects.equals(tracking, s.trackingNumber))
                                .findFirst().ifPresent(matches::add);
                    }    List<
                    T> result = new ArrayList<>();
                    for (int i = 0; i < matches.size(); i++) {
                        ShipmentState s = matches.get(i);
                        ResultSet rs = mock(ResultSet.class);
                        when(rs.getObject(1)).thenReturn(s.shipmentId);
                        when(rs.getObject(2)).thenReturn(s.orderId);
                        when(rs.getString(3)).thenReturn(s.trackingNumber);
                        when(rs.getString(4)).thenReturn(s.status);
                        result.add(rowMapper.mapRow(rs, i));
                    }
                    
                    return result;
                }
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
            return List.of();
        }
                    

        @Overrident update(Str
                    ing sql, Object... args) throws DataAccessException {
            String norm = sql.replaceAll("\\s+", " ").trim().toLowerCase();

            if (norm.startsWith("update inventory set quantity_reserved = quantity_reserved + ?")) {
                int qty = ((Number) args[0]).intValue();
                UUID skuId = (UUID) args[1];
                inventoryBySku.get(skuId).reserved += qty;
                return 1;
            }
            if (norm.startsWit
                    h("insert into inventory_reservation")) {
                UUID resId = (UUID) args[0];
                UUID skuId = (UUID) args[1];
                UUID whId = (UUID) args[2];
                int qty = ((Number) args[3]).intValue();
                String refType = (String) args[4];
                UUID refId = (UUID) args[5];
                String idemp =
                     (String) args[6];
                int ttlMinutes = ((Number) args[7]).intValue();
                reservations.p
                    ut(resId, new ReservationState(
                        resId, skuId, whId, qty, refType, refId, idemp, "ACTIVE",
                        Instant.now().plus(ttlMinutes, ChronoUnit.MINUTES)));
                return 1;
            }
            if (norm.startsWith("update inventory_reservation set status = 'committed'")) {
                UUID resId = (UUID) args[0];
                reservations.computeIfPresent(resId, (k, v) -> v.withStatus("COMMITTED"));
                return 1;
            }
                    
            if (norm.startsWith("update inventory_reservation set status = 'released'")) {
                UUID resId = (UUID) args[0];
                reservations.computeIfPresent(resId, (k, v) -> v.withStatus("RELEASED"));
                return 1;
            }
            if (norm.startsWith("update inventory_reservation set status = 'expired'")) {
                UUID resId = (
                    UUID) args[0];
                reservations.computeIfPresent(resId, (k, v) -> v.withStatus("EXPIRED"));
                return 1;
            }
            if (norm.contains(
                    "set quantity_reserved = greatest(0, quantity_reserved - ?), quantity_on_hand = greatest(0, quantity_on_hand - ?)")) {
                int resDelta = ((Number) args[0]).intValue();
                                
                int onHa
                    dDelta = ((Number) args[1]).intValue();
                UUID skuId = (UUID) args[2];
                InvState inv = inventoryBySku.get(skuId);
                inv.reserved = Math.max(0, inv.reserved - resDelta);inv.onHand = Math.max(0, inv.onHand - onHandDelta);
                return 1;
            }
            if (norm.contains(
                    "set quantity_reserved = greatest(0, quantity_reserved - ?), updated_at = current_timestamp")) {
                int resDelta = ((Number) args[0]).intValue();
                UUID skuId = (UUID) args[1];
                InvState inv = inventoryBySku.get(skuId);
                inv.reserved = Math.max(0, inv.reserved - resDelta);
                return 1;
            }
            if (norm.contains(
                    "set quantity_on_hand = greatest(0, quantity_on_hand - ?), updated_at = current_timestamp")) {
                int onHandDelta = ((Number) args[0]).intValue();
                UUID skuId = (UUID) args[1];
                InvState inv = inventoryBySku.get(skuId);
                inv.onHand = Math.max(0, inv.onHand - onHandDelta);
                                
                return 1
                    
            }
 
                inventoryBySku.get(skuId).onHand += addQty;
                return 1;
            }
            if (norm.startsWith("insert into stock_movement")) {
                UUID skuId = (UUID) args[0];
                UUID whId = (UUID) args[1];
                int qty = ((Number) args[2]).intValue();
                UUID refId = (UUID) args[5];
                String idempKey = (String) args[6];
                String movType = norm.contains("'return'") ? "RETURN" : "ORDER_FULFILLMENT";
                boolean exists = movements.stream().anyMatch(m -> Objects.equals(idempKey, m.idempotencyKey()));
                if (!exists) {
                    movements.add(new MovementState(skuId, whId, movType, qty, "ORDER", refId, idempKey));
                    return 1;
                }
                return 0;
                                
            }
                    
            if (norm.startsWith("insert into inbox_event")) {
 
            if (norm.startsWith("update inbox_event set status = 'processed'")) {
                inboxEvents.put((UUID) args[0], "PROCESSED");
                return 1;
            }
            if (norm.startsWith("insert into shipment (")) {
                UUID shipmentId = (UUID) args[0];
                UUID orderId = (UUID) args[1];
                String tracking = (String) args[6];
                BigDecimal fee = (BigDecimal) args[7];
                Timestamp eta = (Timestamp) args[11];
                shipments.put(shipmentId, new ShipmentState(shipmentId, orderId, tracking, "CREATED", fee, eta));
                return 1;
            }
            if (norm.startsWith("insert into shipment_tracking")) {
                UUID shipmentId = (UUID) args[0];
                String eventId = (String) args[1];
                boolean dup = trackingEvents.stream()
                        .anyMatch(t -> Objects.equals(shipmentId, t.shipmentId())
                                && Objects.equals(eventId, t.eventId()));
                if (dup)
 
                        shipmentId, eventId, (String) args[2], (String) args[3],
                        (String) args[4], (String) args[5], (Timestamp) args[6]));
                return 1;
            }
            if (norm.startsWith("update shipment set shipment_status = ?")) {
                String newStatus = (String) args[0];
                Timestamp shippedCandidate = (Timestamp) args[3];
                Timestamp deliveredCandidate = (Timestamp) args[5];
                UUID shipmentId = (UUID) args[6];
                ShipmentState s = shipments.get(shipmentId);
                s.status = newStatus;
                if (s.shippedAt == null && Set.of("IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED").contains(newStatus)) {
                    s.shippedAt = shippedCandidate;
                }
                if ("DELIVERED".equals(newStatus)) {
                    s.deliveredAt = deliveredCandidate;
                }
                return 1;
            }
            return 1;
        }
    }
}
