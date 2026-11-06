package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.service.ShipmentApplicationService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

/** Seller side of GHN integration: create waybill, print label, sync / cancel shipment. */
@RestController
@RequestMapping("/api/v1/seller/orders/{orderId}/shipment")
@RequiredArgsConstructor
@Tag(name = "Seller Shipment", description = "Create carrier (GHN) waybill, print label and track shipment")
public class SellerShipmentController {

    private final ShipmentApplicationService shipmentApplicationService;

    @PostMapping
    @Operation(summary = "Create GHN waybill for the order")
    public ApiResponse<Map<String, Object>> create(@PathVariable String orderId,
                                                   @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
                                                   Authentication auth) {
        return ApiResponse.ok("Shipment created", shipmentApplicationService.createShipment(sellerId(auth, headerUserId), orderId), traceId());
    }

    @GetMapping
    @Operation(summary = "Get shipment + tracking timeline")
    public ApiResponse<Map<String, Object>> get(@PathVariable String orderId,
                                                @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
                                                Authentication auth) {
        return ApiResponse.ok(shipmentApplicationService.getSellerShipment(sellerId(auth, headerUserId), orderId), traceId());
    }

    @PostMapping("/sync")
    @Operation(summary = "Pull latest status from GHN now")
    public ApiResponse<Map<String, Object>> sync(@PathVariable String orderId,
                                                 @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
                                                 Authentication auth) {
        return ApiResponse.ok("Shipment synced", shipmentApplicationService.syncSellerShipment(sellerId(auth, headerUserId), orderId), traceId());
    }

    @GetMapping("/label")
    @Operation(summary = "Get GHN print URL (size: A5 | 80X80 | 52X70)")
    public ApiResponse<Map<String, Object>> label(@PathVariable String orderId,
                                                  @RequestParam(defaultValue = "A5") String size,
                                                  @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
                                                  Authentication auth) {
        return ApiResponse.ok(shipmentApplicationService.getLabel(sellerId(auth, headerUserId), orderId, size), traceId());
    }

    @PostMapping("/cancel")
    @Operation(summary = "Cancel GHN waybill (only before the parcel is picked up)")
    public ApiResponse<Map<String, Object>> cancel(@PathVariable String orderId,
                                                   @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
                                                   Authentication auth) {
        return ApiResponse.ok("Shipment cancelled", shipmentApplicationService.cancelShipment(sellerId(auth, headerUserId), orderId), traceId());
    }

    private UUID sellerId(Authentication auth, String headerUserId) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId.trim());
            } catch (IllegalArgumentException ignored) {
            }
        }
        if (auth != null && CurrentUser.isSeller(auth)) {
            return CurrentUser.id(auth);
        }
        throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN,
                "Authentication required for seller shipment operations");
    }

    private String traceId() {
        return MDC.get(TraceIdFilter.MDC_KEY);
    }
}

