package com.nexus.commerce.application.port.out;

import com.nexus.commerce.application.dto.CarrierShippingQuote;
import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.ShippingQuoteResult;
import com.nexus.commerce.domain.model.CheckoutItem;

import java.util.List;
import java.util.UUID;

public interface FulfillmentClientPort {

    InventoryReservationResult reserveInventory(UUID checkoutId, UUID orderId, List<CheckoutItem> items, String idempotencyKey);

    ShippingQuoteResult getShippingQuote(String receiverAddress, List<CheckoutItem> items, String carrierServiceCode);

    List<CarrierShippingQuote> getShippingQuotes(String warehouseId, String destinationAddress, List<CheckoutItem> items);

    void releaseReservation(UUID reservationId, String idempotencyKey);

    void commitReservation(UUID reservationId, UUID orderId, String idempotencyKey);
}

