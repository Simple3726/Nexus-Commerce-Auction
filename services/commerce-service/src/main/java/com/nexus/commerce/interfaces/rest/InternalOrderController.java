package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.service.ShipmentApplicationService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

/** Service-to-service endpoint: fulfillment-service pushes carrier (GHN) progress here. */
@RestController
@RequestMapping("/api/v1/internal/orders")
@RequiredArgsConstructor
public class InternalOrderController {

    public record ShipmentStatusUpdate(String orderStatus, String shipmentStatus, String trackingNumber,
                                       String carrierCode, String note) {
    }

    private final ShipmentApplicationService shipmentApplicationService;

    @Value("${nexus.internal.token:nexus-internal-secret-token}")
    private String internalToken;

    @PostMapping("/{orderId}/shipment-status")
    public ResponseEntity<Map<String, Object>> shipmentStatus(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable UUID orderId,
            @RequestBody ShipmentStatusUpdate body) {
        if (token == null || !token.equals(internalToken)) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN, "Invalid internal token");
        }
        shipmentApplicationService.applyShipmentCallback(
                orderId,
                body.orderStatus(),
                body.trackingNumber(),
                body.carrierCode(),
                body.note()
        );
        return ResponseEntity.ok(Map.of("status", "ACCEPTED"));
    }
}