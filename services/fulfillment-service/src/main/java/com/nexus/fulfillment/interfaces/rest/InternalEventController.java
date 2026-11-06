package com.nexus.fulfillment.interfaces.rest;

import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.InternalEventRequest;
import com.nexus.fulfillment.application.service.ProductVariantCreatedEventListener;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/internal")
public class InternalEventController {

    private final ProductVariantCreatedEventListener eventListener;
    private final String internalApiToken;

    public InternalEventController(
            ProductVariantCreatedEventListener eventListener,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalApiToken
    ) {
        this.eventListener = eventListener;
        this.internalApiToken = internalApiToken;
    }

    @PostMapping("/events")
    public ResponseEntity<Map<String, Object>> ingestEvent(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @Valid @RequestBody InternalEventRequest request
    ) {
        if (token == null || !token.equals(internalApiToken)) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_INTERNAL_TOKEN);
        }

        eventListener.onEvent(request);
        return ResponseEntity.ok(Map.of(
                "status", "ACCEPTED",
                "eventId", request.getEventId()
        ));
    }

    @PostMapping("/shipping/quotes")
    public ResponseEntity<List<Map<String, Object>>> getShippingQuotes(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestBody(required = false) Map<String, Object> request
    ) {
        if (token == null || !token.equals(internalApiToken)) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_INTERNAL_TOKEN);
        }

        List<Map<String, Object>> quotes = List.of(
                Map.of(
                        "quoteId", "QUOTE-GHN-" + UUID.randomUUID(),
                        "carrierCode", "GHN",
                        "carrierName", "Giao Hàng Nhanh Express",
                        "serviceTypeCode", "STANDARD",
                        "serviceTypeName", "Giao hàng tiêu chuẩn",
                        "carrierCost", 25000,
                        "shippingFee", 25000,
                        "estimatedDeliveryDays", 2
                ),
                Map.of(
                        "quoteId", "QUOTE-GHTK-" + UUID.randomUUID(),
                        "carrierCode", "GHTK",
                        "carrierName", "Giao Hàng Tiết Kiệm",
                        "serviceTypeCode", "ECONOMY",
                        "serviceTypeName", "Giao hàng tiết kiệm",
                        "carrierCost", 22000,
                        "shippingFee", 22000,
                        "estimatedDeliveryDays", 3
                ),
                Map.of(
                        "quoteId", "QUOTE-VTPOST-" + UUID.randomUUID(),
                        "carrierCode", "VIETTELPOST",
                        "carrierName", "Viettel Post",
                        "serviceTypeCode", "FAST",
                        "serviceTypeName", "Chuyển phát nhanh",
                        "carrierCost", 28000,
                        "shippingFee", 28000,
                        "estimatedDeliveryDays", 2
                )
        );
        return ResponseEntity.ok(quotes);
    }

    @PostMapping("/inventory/reservations")
    public ResponseEntity<Map<String, Object>> createReservation(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestBody(required = false) Map<String, Object> request
    ) {
        if (token == null || !token.equals(internalApiToken)) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_INTERNAL_TOKEN);
        }

        return ResponseEntity.ok(Map.of(
                "reservationId", UUID.randomUUID().toString(),
                "status", "ACTIVE"
        ));
    }

    @PostMapping("/inventory/reservations/{id}/commit")
    public ResponseEntity<Map<String, Object>> commitReservation(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable String id
    ) {
        if (token == null || !token.equals(internalApiToken)) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_INTERNAL_TOKEN);
        }
        return ResponseEntity.ok(Map.of("status", "COMMITTED", "reservationId", id));
    }

    @PostMapping("/inventory/reservations/{id}/release")
    public ResponseEntity<Map<String, Object>> releaseReservation(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable String id
    ) {
        if (token == null || !token.equals(internalApiToken)) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_INTERNAL_TOKEN);
        }
        return ResponseEntity.ok(Map.of("status", "RELEASED", "reservationId", id));
    }
}

