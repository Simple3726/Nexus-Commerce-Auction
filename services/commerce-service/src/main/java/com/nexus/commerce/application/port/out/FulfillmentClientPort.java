package com.nexus.commerce.application.port.out;

import com.nexus.commerce.application.dto.CarrierShippingQuote;
import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.dto.ShippingQuoteResult;
import com.nexus.commerce.domain.model.CheckoutItem;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface FulfillmentClientPort {

    InventoryReservationResult reserveInventory(UUID checkoutId, UUID orderId, List<CheckoutItem> items, String idempotencyKey);

    ShippingQuoteResult getShippingQuote(String receiverAddress, List<CheckoutItem> items, String carrierServiceCode);

    List<CarrierShippingQuote> getShippingQuotes(String warehouseId, ShippingAddressDto destination, List<CheckoutItem> items);

    default List<CarrierShippingQuote> getShippingQuotes(
            String warehouseId,
            ShippingAddressDto destination,
            List<CheckoutItem> items,
            Integer totalWeightGrams,
            Integer lengthCm,
            Integer widthCm,
            Integer heightCm
    ) {
        return getShippingQuotes(warehouseId, destination, items);
    }

    /** Create carrier waybill (GHN) for an order. Idempotent per order on fulfillment side. */
    Map<String, Object> createShipment(Map<String, Object> payload);

    Map<String, Object> getShipmentByOrder(UUID orderId);

    Map<String, Object> syncShipment(UUID orderId);

    Map<String, Object> getShipmentLabel(UUID orderId, String size);

    Map<String, Object> cancelShipment(UUID orderId);

    default Map<String, Object> cancelShipment(UUID orderId, String reason) {
        return cancelShipment(orderId);
    }

    void releaseReservation(UUID reservationId, String idempotencyKey);

    void commitReservation(UUID reservationId, UUID orderId, String idempotencyKey);
}

