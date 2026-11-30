package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.ShippingDtos.CreateShipmentRequest;
import com.nexus.fulfillment.application.dto.ShippingDtos.PrintLabel;
import com.nexus.fulfillment.application.dto.ShippingDtos.ShipmentView;
import com.nexus.fulfillment.application.dto.ShippingDtos.TrackingEvent;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import com.nexus.fulfillment.infrastructure.ghn.GhnClient;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Phase 3 + 4: create GHN waybill, print label, cancel, track and sync status (webhook / polling).
 */
@Service
@Slf4j
public class ShipmentService {

    private static final String DEFAULT_WAREHOUSE = "WH_001";
    private static final Set<String> CANCELLABLE = Set.of("CREATED", "PICKING");
    /** Forward-only progress ranking so out-of-order callbacks never move a shipment backwards. */
    private static final Map<String, Integer> RANK =
            Map.of("CREATED", 0, "PICKING", 1, "IN_TRANSIT", 2, "OUT_FOR_DELIVERY", 3);

    private final JdbcTemplate jdbc;
    private final GhnClient ghnClient;
    private final GhnPayloadFactory payloadFactory;
    private final GhnAddressValidator addressValidator;
    private final CommerceOrderNotifier notifier;

    public ShipmentService(JdbcTemplate jdbc, GhnClient ghnClient, GhnPayloadFactory payloadFactory,
                           GhnAddressValidator addressValidator, CommerceOrderNotifier notifier) {
        this.jdbc = jdbc;
        this.ghnClient = ghnClient;
        this.payloadFactory = payloadFactory;
        this.addressValidator = addressValidator;
        this.notifier = notifier;
    }

    private record Row(UUID shipmentId, UUID orderId, String trackingNumber, String status) {
    }

    // ------------------------------------------------------------------ create

    @Transactional
    public ShipmentView create(CreateShipmentRequest req) {
        if (req.orderId() == null || req.orderNumber() == null || req.orderNumber().isBlank()) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_EVENT_PAYLOAD, "orderId and orderNumber are required");
        }
        Row existing = findActiveByOrder(req.orderId());
        if (existing != null) {
            log.info("Shipment already exists for order {} -> returning existing {}", req.orderId(), existing.trackingNumber());
            return view(existing);
        }

        int serviceType = req.serviceTypeCode() != null && req.serviceTypeCode().matches("[25]")
                ? Integer.parseInt(req.serviceTypeCode()) : payloadFactory.serviceTypeFor(req.items(), req.totalWeightGrams());

        UUID warehouseId = queryUuid("select warehouse_id from warehouse where warehouse_code = ?",
                req.warehouseId() == null || req.warehouseId().isBlank() ? DEFAULT_WAREHOUSE : req.warehouseId());
        UUID carrierId = queryUuid("select carrier_id from carrier where carrier_code = 'GHN'");
        UUID carrierServiceId = queryUuid(
                "select carrier_service_id from carrier_service where carrier_id = ? and service_code = ?",
                carrierId, String.valueOf(serviceType));

        // Re-creating a waybill after a cancelled one must not collide with unique shipment_code / idempotency_key.
        Integer previous = jdbc.queryForObject("select count(*) from shipment where order_id = ?", Integer.class, req.orderId());
        int attempt = previous == null ? 0 : previous;
        String attemptSuffix = attempt > 0 ? "-R" + attempt : "";

        String baseOrderCode = req.orderNumber();
        String clientOrderCode = baseOrderCode.length() + attemptSuffix.length() > 50
                ? baseOrderCode.substring(0, 50 - attemptSuffix.length()) + attemptSuffix
                : baseOrderCode + attemptSuffix;
        var receiver = addressValidator.canonicalize(req.receiver());
        Map<String, Object> body = payloadFactory.build(receiver, req.items(), serviceType, true,
                clientOrderCode, req.codAmount(), req.insuranceValue(), req.note(),
                req.totalWeightGrams(), req.lengthCm(), req.widthCm(), req.heightCm());

        JsonNode data;
        try {
            data = ghnClient.createOrder(body).path("data");
        } catch (BusinessException ex) {
            if (!GhnPayloadFactory.isToAddressConflict(ex)) {
                throw ex;
            }
            log.warn("GHN createOrder hit TO_ADDRESS_CONFLICT for order {}, retrying with ward+province fallback",
                    req.orderNumber());
            Map<String, Object> fallbackBody = payloadFactory.withWardProvinceToAddressFallback(body, receiver, req.note());
            data = ghnClient.createOrder(fallbackBody).path("data");
        }
        String orderCode = data.path("order_code").asText(null);
        if (orderCode == null || orderCode.isBlank()) {
            throw new BusinessException(FulfillmentErrorCode.GHN_API_ERROR, "GHN did not return an order_code");
        }
        BigDecimal fee = BigDecimal.valueOf(data.path("total_fee").asLong(0));
        Instant eta = ShippingQuoteService.parseInstant(data.path("expected_delivery_time").asText(null));

        UUID shipmentId = UUID.randomUUID();
        String shipmentCode = "SHP-" + req.orderNumber();
        shipmentCode = shipmentCode.length() + attemptSuffix.length() > 50
                ? shipmentCode.substring(0, 50 - attemptSuffix.length()) + attemptSuffix
                : shipmentCode + attemptSuffix;

        jdbc.update("""
                        insert into shipment (shipment_id, order_id, warehouse_id, carrier_id, carrier_service_id,
                          shipment_code, tracking_number, shipment_status, shipping_fee, receiver_name, receiver_phone,
                          shipping_address, estimated_delivery_at, idempotency_key)
                        values (?,?,?,?,?,?,?,'CREATED',?,?,?,?,?,?)""",
                shipmentId, req.orderId(), warehouseId, carrierId, carrierServiceId,
                shipmentCode, orderCode, fee, receiver.fullName(), receiver.phone(),
                receiver.fullAddress(), eta == null ? null : Timestamp.from(eta),
                "ghn-ship-" + req.orderId() + (attempt > 0 ? "-r" + attempt : ""));

        recordEvent(shipmentId, "create|" + orderCode, "ready_to_pick", "CREATED",
                "Đã khởi tạo vận đơn GHN thành công", null, Instant.now());
        notifier.notifyShipment(req.orderId(), "PROCESSING", "CREATED", orderCode, "Đã tạo vận đơn GHN " + orderCode);
        return view(new Row(shipmentId, req.orderId(), orderCode, "CREATED"));
    }

    // ------------------------------------------------------------------ read

    @Transactional(readOnly = true)
    public ShipmentView getByOrder(UUID orderId) {
        Row row = findLatestByOrder(orderId);
        if (row == null) throw new BusinessException(FulfillmentErrorCode.SHIPMENT_NOT_FOUND);
        return view(row);
    }

    @Transactional(readOnly = true)
    public PrintLabel label(UUID orderId, String size) {
        Row row = requireActive(orderId);
        String token = ghnClient.generatePrintToken(List.of(row.trackingNumber()));
        return new PrintLabel(row.trackingNumber(), token, ghnClient.printUrl(token, size));
    }

    // ------------------------------------------------------------------ cancel

    @Transactional
    public ShipmentView cancel(UUID orderId) {
        return cancel(orderId, null);
    }

    /** Cancels the waybill at GHN first; local state only changes once GHN accepted the cancellation. */
    @Transactional
    public ShipmentView cancel(UUID orderId, String reason) {
        Row row = requireActive(orderId);
        if (!CANCELLABLE.contains(row.status())) {
            throw new BusinessException(FulfillmentErrorCode.SHIPMENT_NOT_CANCELLABLE);
        }
        ghnClient.cancelOrders(List.of(row.trackingNumber()));
        String description = reason == null || reason.isBlank()
                ? "Đã hủy vận đơn" : "Đã hủy vận đơn: " + reason.trim();
        applyStatus(row, "cancel", "cancel|" + row.trackingNumber(), description, null, Instant.now());
        return view(new Row(row.shipmentId(), row.orderId(), row.trackingNumber(), "CANCELLED"));
    }

    // ------------------------------------------------------------------ sync (polling) & webhook

    /** Pull latest status + history from GHN (/shipping-order/detail). */
    @Transactional
    public ShipmentView sync(UUID orderId) {
        Row row = findLatestByOrder(orderId);
        if (row == null) throw new BusinessException(FulfillmentErrorCode.SHIPMENT_NOT_FOUND);
        syncRow(row);
        return view(findLatestByOrder(orderId));
    }

    @Transactional
    public int syncActiveShipments(int limit) {
        List<Row> rows = jdbc.query("""
                select shipment_id, order_id, tracking_number, shipment_status from shipment
                where tracking_number is not null
                  and shipment_status not in ('DELIVERED','RETURNED','CANCELLED','LOST','DAMAGED','SCRAPPED')
                order by updated_at asc limit ?""", (rs, i) -> new Row(
                (UUID) rs.getObject(1), (UUID) rs.getObject(2), rs.getString(3), rs.getString(4)), limit);
        int ok = 0;
        for (Row r : rows) {
            try {
                syncRow(r);
                ok++;
            } catch (Exception ex) {
                log.warn("Sync failed for {}: {}", r.trackingNumber(), ex.getMessage());
            }
        }
        return ok;
    }

    private void syncRow(Row row) {
        JsonNode data = ghnClient.getOrderDetail(row.trackingNumber()).path("data");
        JsonNode logs = data.path("log");
        if (logs.isArray()) {
            for (JsonNode l : logs) {
                String st = l.path("status").asText(null);
                String at = l.path("updated_date").asText(null);
                if (st == null) continue;
                Instant when = ShippingQuoteService.parseInstant(at);
                applyStatus(row, st, st + "|" + (at == null ? "" : at), null, null, when == null ? Instant.now() : when);
            }
        } else {
            String st = data.path("status").asText(null);
            if (st != null) applyStatus(row, st, "sync|" + st, null, null, Instant.now());
        }
    }

    /** GHN webhook (Type=switch_status ...). Idempotent on OrderCode+Type+Time. */
    @Transactional
    public boolean handleWebhook(JsonNode payload) {
        String orderCode = payload.path("OrderCode").asText(null);
        String type = payload.path("Type").asText("");
        if (orderCode == null || orderCode.isBlank()) return false;
        Row row = findByTracking(orderCode);
        if (row == null) {
            log.warn("GHN webhook for unknown order code {}", orderCode);
            return false;
        }
        if (!"switch_status".equals(type) && !"create".equals(type)) {
            log.debug("Ignoring GHN webhook type {} for {}", type, orderCode);
            return true;
        }
        String status = payload.path("Status").asText(null);
        if (status == null) return false;
        String time = payload.path("Time").asText("");
        String reason = payload.path("Reason").asText("");
        String desc = reason.isBlank() ? payload.path("Description").asText(null) : reason;
        Instant when = ShippingQuoteService.parseInstant(time);
        applyStatus(row, status, orderCode + "|" + type + "|" + time, desc,
                payload.path("Warehouse").asText(null), when == null ? Instant.now() : when);
        return true;
    }

    // ------------------------------------------------------------------ internals

    /** @return true if the event was new (not a duplicate). */
    private boolean applyStatus(Row row, String ghnStatus, String eventId, String description,
                                String location, Instant occurredAt) {
        GhnStatusMapper.Mapped mapped = GhnStatusMapper.map(ghnStatus);
        boolean inserted = recordEvent(row.shipmentId(), eventId, ghnStatus, mapped.shipmentStatus(),
                description, location, occurredAt);
        if (!inserted) return false;

        String current = jdbc.queryForObject("select shipment_status from shipment where shipment_id = ?",
                String.class, row.shipmentId());
        if (GhnStatusMapper.TERMINAL.contains(current) || current.equals(mapped.shipmentStatus())) return true;
        Integer cur = RANK.get(current);
        Integer next = RANK.get(mapped.shipmentStatus());
        if (cur != null && next != null && next < cur) return true; // stale callback

        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update("""
                        update shipment set shipment_status = ?, updated_at = ?, version = version + 1,
                          shipped_at = case when shipped_at is null and ? in ('IN_TRANSIT','OUT_FOR_DELIVERY','DELIVERED') then ? else shipped_at end,
                          delivered_at = case when ? = 'DELIVERED' then ? else delivered_at end
                        where shipment_id = ?""",
                mapped.shipmentStatus(), now, mapped.shipmentStatus(), Timestamp.from(occurredAt),
                mapped.shipmentStatus(), Timestamp.from(occurredAt), row.shipmentId());

        if ("DELIVERED".equals(mapped.shipmentStatus())) {
            jdbc.update("""
                    insert into carrier_performance (carrier_id, shipment_id, delivery_success, delivery_time_minutes)
                    select carrier_id, shipment_id, true,
                           (extract(epoch from (delivered_at - created_at)) / 60)::int
                    from shipment where shipment_id = ? on conflict (shipment_id) do nothing""", row.shipmentId());
        }
        notifier.notifyShipment(row.orderId(), mapped.orderStatus(), mapped.shipmentStatus(), row.trackingNumber(),
                description);
        return true;
    }

    private boolean recordEvent(UUID shipmentId, String eventId, String external, String internal,
                                String description, String location, Instant occurredAt) {
        return jdbc.update("""
                        insert into shipment_tracking (shipment_id, external_event_id, external_status, internal_status,
                          location, description, occurred_at)
                        values (?,?,?,?,?,?,?) on conflict (shipment_id, external_event_id) do nothing""",
                shipmentId, truncate(eventId, 100), external, internal, truncate(location, 255), description,
                Timestamp.from(occurredAt)) > 0;
    }

    private ShipmentView view(Row row) {
        Map<String, Object> s = jdbc.queryForMap("""
                select s.shipment_status, s.shipping_fee, s.estimated_delivery_at, s.shipped_at, s.delivered_at, c.carrier_code
                from shipment s join carrier c on c.carrier_id = s.carrier_id where s.shipment_id = ?""", row.shipmentId());
        List<TrackingEvent> events = jdbc.query("""
                select external_status, internal_status, description, location, occurred_at
                from shipment_tracking where shipment_id = ? order by occurred_at desc, created_at desc""",
                (rs, i) -> new TrackingEvent(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        rs.getTimestamp(5).toInstant()), row.shipmentId());
        return new ShipmentView(row.shipmentId(), row.orderId(), (String) s.get("carrier_code"), row.trackingNumber(),
                (String) s.get("shipment_status"), (BigDecimal) s.get("shipping_fee"),
                instant(s.get("estimated_delivery_at")), instant(s.get("shipped_at")), instant(s.get("delivered_at")),
                events);
    }

    private Row requireActive(UUID orderId) {
        Row row = findActiveByOrder(orderId);
        if (row == null) throw new BusinessException(FulfillmentErrorCode.SHIPMENT_NOT_FOUND);
        return row;
    }

    private Row findActiveByOrder(UUID orderId) {
        return one("select shipment_id, order_id, tracking_number, shipment_status from shipment " +
                "where order_id = ? and shipment_status <> 'CANCELLED'", orderId);
    }

    private Row findLatestByOrder(UUID orderId) {
        return one("select shipment_id, order_id, tracking_number, shipment_status from shipment " +
                "where order_id = ? order by created_at desc limit 1", orderId);
    }

    private Row findByTracking(String trackingNumber) {
        return one("select shipment_id, order_id, tracking_number, shipment_status from shipment " +
                "where tracking_number = ?", trackingNumber);
    }

    private Row one(String sql, Object... args) {
        List<Row> rows = jdbc.query(sql, (rs, i) -> new Row((UUID) rs.getObject(1), (UUID) rs.getObject(2),
                rs.getString(3), rs.getString(4)), args);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private UUID queryUuid(String sql, Object... args) {
        try {
            return jdbc.queryForObject(sql, UUID.class, args);
        } catch (EmptyResultDataAccessException e) {
            throw new BusinessException(FulfillmentErrorCode.CARRIER_NOT_CONFIGURED);
        }
    }

    private static Instant instant(Object ts) {
        return ts instanceof Timestamp t ? t.toInstant() : null;
    }

    private static String truncate(String s, int max) {
        return s == null || s.length() <= max ? s : s.substring(0, max);
    }
}

