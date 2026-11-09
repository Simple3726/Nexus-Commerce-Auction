package com.nexus.fulfillment.application.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** DTOs for shipping quote / shipment APIs. Address is 2-level: province (city) + ward. */
public final class ShippingDtos {

    private ShippingDtos() {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Address(String fullName, String phone, String street, String ward, String city, String country) {
        /** Free-text address sent to GHN as to_address. */
        public String fullAddress() {
            StringBuilder sb = new StringBuilder();
            append(sb, street);
            append(sb, ward);
            append(sb, city);
            return sb.toString();
        }

        private static void append(StringBuilder sb, String part) {
            if (part != null && !part.isBlank()) {
                if (sb.length() > 0) sb.append(", ");
                sb.append(part.trim());
            }
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Item(
            UUID productId,
            UUID skuId,
            String name,
            String code,
            int quantity,
            BigDecimal price,
            Integer weightGrams,
            Integer lengthCm,
            Integer widthCm,
            Integer heightCm
    ) {
        public Item(UUID productId, UUID skuId, String name, String code, int quantity, BigDecimal price) {
            this(productId, skuId, name, code, quantity, price, null, null, null, null);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record QuoteRequest(
            String warehouseId,
            Address destination,
            List<Item> items,
            BigDecimal orderValue,
            Integer totalWeightGrams,
            Integer lengthCm,
            Integer widthCm,
            Integer heightCm
    ) {
        public QuoteRequest(String warehouseId, Address destination, List<Item> items, BigDecimal orderValue) {
            this(warehouseId, destination, items, orderValue, null, null, null, null);
        }
    }

    public record CarrierQuote(
            String quoteId,
            String carrierCode,
            String carrierName,
            String serviceTypeCode,
            String serviceTypeName,
            BigDecimal carrierCost,
            int estimatedDeliveryDays,
            Instant estimatedDeliveryAt
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CreateShipmentRequest(
            UUID orderId,
            String orderNumber,
            String warehouseId,
            Address receiver,
            List<Item> items,
            String serviceTypeCode,
            BigDecimal codAmount,
            BigDecimal insuranceValue,
            String note,
            Integer totalWeightGrams,
            Integer lengthCm,
            Integer widthCm,
            Integer heightCm
    ) {
        public CreateShipmentRequest(
                UUID orderId,
                String orderNumber,
                String warehouseId,
                Address receiver,
                List<Item> items,
                String serviceTypeCode,
                BigDecimal codAmount,
                BigDecimal insuranceValue,
                String note
        ) {
            this(orderId, orderNumber, warehouseId, receiver, items, serviceTypeCode, codAmount, insuranceValue, note,
                    null, null, null, null);
        }
    }

    public record TrackingEvent(String externalStatus, String internalStatus, String description,
                                String location, Instant occurredAt) {
    }

    public record ShipmentView(
            UUID shipmentId,
            UUID orderId,
            String carrierCode,
            String trackingNumber,
            String status,
            BigDecimal shippingFee,
            Instant estimatedDeliveryAt,
            Instant shippedAt,
            Instant deliveredAt,
            List<TrackingEvent> events
    ) {
    }

    public record PrintLabel(String trackingNumber, String printToken, String url) {
    }
}

