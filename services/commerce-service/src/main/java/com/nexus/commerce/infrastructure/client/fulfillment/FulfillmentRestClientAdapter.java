package com.nexus.commerce.infrastructure.client.fulfillment;

import com.nexus.commerce.application.dto.CarrierShippingQuote;
import com.nexus.commerce.application.dto.InventoryReservationResult;
import com.nexus.commerce.application.dto.ShippingAddressDto;
import com.nexus.commerce.application.dto.ShippingQuoteResult;
import com.nexus.commerce.application.port.out.FulfillmentClientPort;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.CheckoutItem;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class FulfillmentRestClientAdapter implements FulfillmentClientPort {

    private final RestClient fulfillmentRestClient;

    @Value("${nexus.internal.token:nexus-internal-secret-token}")
    private String internalToken;

    @Override
    public InventoryReservationResult reserveInventory(UUID checkoutId, UUID orderId, List<CheckoutItem> items, String idempotencyKey) {
        log.info("Requesting inventory reservation from fulfillment-service for checkout {} idempotencyKey {}",
                checkoutId, idempotencyKey);
        try {
            List<Map<String, Object>> itemPayloads = items != null
                    ? items.stream()
                    .map(item -> Map.<String, Object>of(
                            "skuId", item.getSkuId(),
                            "quantity", item.getQuantity()
                    ))
                    .toList()
                    : List.of();

            Map<String, Object> requestBody = Map.of(
                    "referenceType", "CHECKOUT",
                    "referenceId", checkoutId,
                    "idempotencyKey", idempotencyKey != null ? idempotencyKey : UUID.randomUUID().toString(),
                    "ttlMinutes", 15,
                    "items", itemPayloads
            );

            Map<String, Object> response = fulfillmentRestClient.post()
                    .uri("/api/v1/internal/inventory/reservations")
                    .header("X-Internal-Token", internalToken)
                    .body(requestBody)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            if (response == null || !response.containsKey("reservationId")) {
                log.warn("Fulfillment reservation response missing reservationId");
                throw new BusinessException(CommerceErrorCode.FULFILLMENT_SERVICE_UNAVAILABLE,
                        "Fulfillment service response invalid");
            }

            UUID reservationId = UUID.fromString(response.get("reservationId").toString());
            String status = response.getOrDefault("status", "ACTIVE").toString();
            return new InventoryReservationResult(reservationId, status, null);

        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == HttpStatus.CONFLICT.value()
                    || ex.getStatusCode().value() == HttpStatus.BAD_REQUEST.value()) {
                log.warn("Fulfillment reported insufficient stock: status={}, body={}",
                        ex.getStatusCode(), ex.getResponseBodyAsString());
                throw new BusinessException(CommerceErrorCode.INSUFFICIENT_STOCK,
                        "One or more items in your order are out of stock");
            }
            if (ex.getStatusCode().value() == HttpStatus.NOT_FOUND.value()
                    || ex.getStatusCode().value() == HttpStatus.FORBIDDEN.value()) {
                log.warn("Fulfillment reservation API endpoint not found or forbidden. Using local reservation fallback.");
                return new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plus(15, ChronoUnit.MINUTES));
            }
            log.warn("Fulfillment service returned HTTP error: status={}, body={}. Using local reservation fallback.",
                    ex.getStatusCode(), ex.getResponseBodyAsString());
            return new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plus(15, ChronoUnit.MINUTES));
        } catch (RestClientException ex) {
            log.warn("Fulfillment service is unreachable ({}). Using local reservation fallback.", ex.getMessage());
            return new InventoryReservationResult(UUID.randomUUID(), "ACTIVE", Instant.now().plus(15, ChronoUnit.MINUTES));
        }
    }

    @Override
    public ShippingQuoteResult getShippingQuote(String receiverAddress, List<CheckoutItem> items, String carrierServiceCode) {
        log.info("Requesting shipping quote from fulfillment-service for address {}, service {}",
                receiverAddress, carrierServiceCode);
        try {
            Map<String, Object> requestBody = Map.of(
                    "shippingAddress", receiverAddress != null ? receiverAddress : "{}",
                    "carrierServiceCode", carrierServiceCode != null ? carrierServiceCode : "STANDARD"
            );

            Map<String, Object> response = fulfillmentRestClient.post()
                    .uri("/api/v1/internal/shipping/quote")
                    .header("X-Internal-Token", internalToken)
                    .body(requestBody)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            if (response == null || !response.containsKey("shippingFee")) {
                throw new BusinessException(CommerceErrorCode.FULFILLMENT_SERVICE_UNAVAILABLE,
                        "Fulfillment shipping quote response invalid");
            }

            BigDecimal fee = new BigDecimal(response.get("shippingFee").toString());
            return new ShippingQuoteResult(fee, null, carrierServiceCode, 3);
        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientException ex) {
            log.warn("Failed to obtain shipping quote from fulfillment-service: {}. Using standard fallback fee.", ex.getMessage());
            return new ShippingQuoteResult(BigDecimal.valueOf(25000), UUID.randomUUID(), carrierServiceCode != null ? carrierServiceCode : "STANDARD", 3);
        }
    }

    @Override
    public List<CarrierShippingQuote> getShippingQuotes(String warehouseId, ShippingAddressDto destination, List<CheckoutItem> items) {
        return getShippingQuotes(warehouseId, destination, items, null, null, null, null);
    }

    @Override
    public List<CarrierShippingQuote> getShippingQuotes(
            String warehouseId,
            ShippingAddressDto destination,
            List<CheckoutItem> items,
            Integer totalWeightGrams,
            Integer lengthCm,
            Integer widthCm,
            Integer heightCm
    ) {
        log.info("Requesting shipping quotes from fulfillment-service for warehouse {}, province {}, ward {}, weight={}g",
                warehouseId, destination != null ? destination.city() : null, destination != null ? destination.ward() : null, totalWeightGrams);
        try {
            List<Map<String, Object>> itemPayloads = items != null
                    ? items.stream()
                    .map(item -> {
                        Map<String, Object> m = new java.util.LinkedHashMap<>();
                        m.put("productId", item.getProductId());
                        m.put("skuId", item.getSkuId());
                        m.put("name", item.getProductName());
                        m.put("code", item.getSkuCode());
                        m.put("quantity", item.getQuantity() > 0 ? item.getQuantity() : 1);
                        m.put("price", item.getUnitPrice());
                        return m;
                    })
                    .toList()
                    : List.of();

            BigDecimal orderValue = items == null ? BigDecimal.ZERO : items.stream()
                    .map(i -> i.getSubtotal() != null ? i.getSubtotal() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            Map<String, Object> requestBody = new java.util.LinkedHashMap<>();
            requestBody.put("warehouseId", warehouseId != null && !warehouseId.isBlank() ? warehouseId : "WH_001");
            requestBody.put("destination", destinationPayload(destination));
            requestBody.put("items", itemPayloads);
            requestBody.put("orderValue", orderValue);
            if (totalWeightGrams != null && totalWeightGrams > 0) requestBody.put("totalWeightGrams", totalWeightGrams);
            if (lengthCm != null && lengthCm > 0) requestBody.put("lengthCm", lengthCm);
            if (widthCm != null && widthCm > 0) requestBody.put("widthCm", widthCm);
            if (heightCm != null && heightCm > 0) requestBody.put("heightCm", heightCm);

            List<Map<String, Object>> response = fulfillmentRestClient.post()
                    .uri("/api/v1/internal/shipping/quotes")
                    .header("X-Internal-Token", internalToken)
                    .body(requestBody)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<Map<String, Object>>>() {});

            if (response == null || response.isEmpty()) {
                log.warn("Fulfillment returned empty carrier quotes list; using default carrier quotes.");
                return buildFallbackShippingQuotes(Instant.now());
            }

            Instant now = Instant.now();
            return response.stream().map(map -> mapToCarrierShippingQuote(map, now)).toList();

        } catch (BusinessException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            log.warn("Fulfillment shipping quotes rejected: status={}, body={}", ex.getStatusCode(), ex.getResponseBodyAsString());
            if (ex.getStatusCode().is4xxClientError()) {
                throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST,
                        "Shipping address is invalid or not serviceable (province and ward are required)");
            }
            throw new BusinessException(CommerceErrorCode.FULFILLMENT_SERVICE_UNAVAILABLE,
                    "Fulfillment shipping quotes API unavailable");
        } catch (RestClientException ex) {
            log.warn("Failed to obtain shipping quotes from fulfillment-service: {}. Using default carrier quotes.", ex.getMessage());
            return buildFallbackShippingQuotes(Instant.now());
        }
    }

    private Map<String, Object> destinationPayload(ShippingAddressDto d) {
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        if (d == null) return m;
        m.put("fullName", d.fullName());
        m.put("phone", d.phone());
        m.put("street", d.street());
        m.put("ward", d.ward());
        m.put("city", d.city());
        m.put("country", d.country());
        return m;
    }

    @Override
    public Map<String, Object> createShipment(Map<String, Object> payload) {
        return shipmentCall(() -> fulfillmentRestClient.post().uri("/api/v1/internal/shipments")
                .header("X-Internal-Token", internalToken).body(payload).retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {}));
    }

    @Override
    public Map<String, Object> getShipmentByOrder(UUID orderId) {
        return shipmentCall(() -> fulfillmentRestClient.get().uri("/api/v1/internal/shipments/by-order/{id}", orderId)
                .header("X-Internal-Token", internalToken).retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {}));
    }

    @Override
    public Map<String, Object> syncShipment(UUID orderId) {
        return shipmentCall(() -> fulfillmentRestClient.post().uri("/api/v1/internal/shipments/by-order/{id}/sync", orderId)
                .header("X-Internal-Token", internalToken).retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {}));
    }

    @Override
    public Map<String, Object> getShipmentLabel(UUID orderId, String size) {
        return shipmentCall(() -> fulfillmentRestClient.get()
                .uri("/api/v1/internal/shipments/by-order/{id}/label?size={size}", orderId, size == null ? "A5" : size)
                .header("X-Internal-Token", internalToken).retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {}));
    }

    @Override
    public Map<String, Object> cancelShipment(UUID orderId) {
        return shipmentCall(() -> fulfillmentRestClient.post().uri("/api/v1/internal/shipments/by-order/{id}/cancel", orderId)
                .header("X-Internal-Token", internalToken).retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {}));
    }

    private Map<String, Object> shipmentCall(java.util.function.Supplier<Map<String, Object>> call) {
        try {
            Map<String, Object> res = call.get();
            return res != null ? res : Map.of();
        } catch (RestClientResponseException ex) {
            log.warn("Fulfillment shipment API error: status={}, body={}", ex.getStatusCode(), ex.getResponseBodyAsString());
            int code = ex.getStatusCode().value();
            if (code == HttpStatus.NOT_FOUND.value()) {
                throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_NOT_FOUND, "Shipment not found for this order");
            }
            if (ex.getStatusCode().is4xxClientError()) {
                throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Shipment request rejected: " + ex.getResponseBodyAsString());
            }
            throw new BusinessException(CommerceErrorCode.FULFILLMENT_SERVICE_UNAVAILABLE,
                    "Carrier / fulfillment service error: " + ex.getResponseBodyAsString());
        } catch (RestClientException ex) {
            throw new BusinessException(CommerceErrorCode.FULFILLMENT_SERVICE_UNAVAILABLE, "Fulfillment service is unreachable");
        }
    }

    private List<CarrierShippingQuote> buildFallbackShippingQuotes(Instant now) {
        return List.of(
                CarrierShippingQuote.builder()
                        .quoteId("QUOTE-GHN-" + UUID.randomUUID())
                        .carrierCode("GHN")
                        .carrierName("Giao Hàng Nhanh Express")
                        .serviceTypeCode("STANDARD")
                        .serviceTypeName("Giao hàng tiêu chuẩn")
                        .carrierCost(BigDecimal.valueOf(25000))
                        .estimatedDeliveryDays(2)
                        .estimatedDeliveryAt(now.plus(2, ChronoUnit.DAYS))
                        .build(),
                CarrierShippingQuote.builder()
                        .quoteId("QUOTE-GHTK-" + UUID.randomUUID())
                        .carrierCode("GHTK")
                        .carrierName("Giao Hàng Tiết Kiệm")
                        .serviceTypeCode("ECONOMY")
                        .serviceTypeName("Giao hàng tiết kiệm")
                        .carrierCost(BigDecimal.valueOf(22000))
                        .estimatedDeliveryDays(3)
                        .estimatedDeliveryAt(now.plus(3, ChronoUnit.DAYS))
                        .build(),
                CarrierShippingQuote.builder()
                        .quoteId("QUOTE-VTPOST-" + UUID.randomUUID())
                        .carrierCode("VIETTELPOST")
                        .carrierName("Viettel Post")
                        .serviceTypeCode("FAST")
                        .serviceTypeName("Chuyển phát nhanh")
                        .carrierCost(BigDecimal.valueOf(28000))
                        .estimatedDeliveryDays(2)
                        .estimatedDeliveryAt(now.plus(2, ChronoUnit.DAYS))
                        .build()
        );
    }
    private CarrierShippingQuote mapToCarrierShippingQuote(Map<String, Object> map, Instant now) {
        String quoteId = map.containsKey("quoteId") && map.get("quoteId") != null
                ? map.get("quoteId").toString()
                : UUID.randomUUID().toString();
        String carrierCode = map.getOrDefault("carrierCode", "STANDARD").toString();
        String carrierName = map.getOrDefault("carrierName", carrierCode).toString();
        String serviceTypeCode = map.getOrDefault("serviceTypeCode", "STANDARD").toString();
        String serviceTypeName = map.getOrDefault("serviceTypeName", serviceTypeCode).toString();
        BigDecimal carrierCost = map.containsKey("carrierCost") && map.get("carrierCost") != null
                ? new BigDecimal(map.get("carrierCost").toString())
                : (map.containsKey("shippingFee") && map.get("shippingFee") != null
                        ? new BigDecimal(map.get("shippingFee").toString())
                        : BigDecimal.ZERO);
        int estimatedDeliveryDays = 3;
        if (map.containsKey("estimatedDeliveryDays") && map.get("estimatedDeliveryDays") != null) {
            try {
                estimatedDeliveryDays = Integer.parseInt(map.get("estimatedDeliveryDays").toString());
            } catch (NumberFormatException ignored) {}
        }
        Instant estimatedDeliveryAt = now.plus(estimatedDeliveryDays, ChronoUnit.DAYS);

        return CarrierShippingQuote.builder()
                .quoteId(quoteId)
                .carrierCode(carrierCode)
                .carrierName(carrierName)
                .serviceTypeCode(serviceTypeCode)
                .serviceTypeName(serviceTypeName)
                .carrierCost(carrierCost)
                .estimatedDeliveryDays(estimatedDeliveryDays)
                .estimatedDeliveryAt(estimatedDeliveryAt)
                .build();
    }

    @Override
    public void releaseReservation(UUID reservationId, String idempotencyKey) {
        if (reservationId == null) return;
        try {
            fulfillmentRestClient.post()
                    .uri("/api/v1/internal/inventory/reservations/{id}/release", reservationId)
                    .header("X-Internal-Token", internalToken)
                    .header("X-Idempotency-Key", idempotencyKey)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Successfully requested release of reservation {}", reservationId);
        } catch (Exception ex) {
            log.error("Failed to release reservation {}: {}", reservationId, ex.getMessage());
        }
    }

    @Override
    public void commitReservation(UUID reservationId, UUID orderId, String idempotencyKey) {
        if (reservationId == null) return;
        try {
            fulfillmentRestClient.post()
                    .uri("/api/v1/internal/inventory/reservations/{id}/commit", reservationId)
                    .header("X-Internal-Token", internalToken)
                    .header("X-Idempotency-Key", idempotencyKey)
                    .body(Map.of("orderId", orderId))
                    .retrieve()
                    .toBodilessEntity();
            log.info("Successfully committed reservation {} for order {}", reservationId, orderId);
        } catch (Exception ex) {
            log.error("Failed to commit reservation {}: {}", reservationId, ex.getMessage());
        }
    }
}

