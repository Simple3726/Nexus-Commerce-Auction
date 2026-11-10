package com.nexus.fulfillment.application.service;

import java.util.Locale;
import java.util.Set;

/**
 * Maps GHN order status (https://developer.ghn.vn/vi/docs/master-data/order-status)
 * to Nexus shipment status and to the Commerce order status it should drive.
 */
public final class GhnStatusMapper {

    public record Mapped(String shipmentStatus, String orderStatus) {
    }

    /** Statuses after which the shipment will not progress any more. */
    public static final Set<String> TERMINAL = Set.of("DELIVERED", "RETURNED", "CANCELLED", "LOST", "DAMAGED", "SCRAPPED");

    private GhnStatusMapper() {
    }

    public static Mapped map(String ghnStatus) {
        String s = ghnStatus == null ? "" : ghnStatus.trim().toLowerCase(Locale.ROOT);
        return switch (s) {
            case "ready_to_pick" -> new Mapped("CREATED", "PROCESSING");
            case "picking", "money_collect_picking" -> new Mapped("PICKING", "PROCESSING");
            case "picked", "storing", "sorting", "transporting" -> new Mapped("IN_TRANSIT", "SHIPPED");
            case "delivering", "money_collect_delivering" -> new Mapped("OUT_FOR_DELIVERY", "SHIPPED");
            case "delivered" -> new Mapped("DELIVERED", "DELIVERED");
            case "delivery_fail" -> new Mapped("DELIVERY_FAILED", null);
            case "waiting_to_return", "return", "return_transporting", "return_sorting", "returning" ->
                    new Mapped("RETURNING", null);
            case "return_fail" -> new Mapped("RETURN_FAILED", null);
            case "returned" -> new Mapped("RETURNED", null);
            case "cancel" -> new Mapped("CANCELLED", null);
            case "lost" -> new Mapped("LOST", null);
            case "damage" -> new Mapped("DAMAGED", null);
            case "scrap" -> new Mapped("SCRAPPED", null);
            case "exception" -> new Mapped("EXCEPTION", null);
            default -> new Mapped("EXCEPTION", null);
        };
    }
}

