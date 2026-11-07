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

/** Buyer-facing shipment tracking (GHN waybill + timeline). */
@RestController
@RequestMapping("/api/v1/orders/{orderId}/tracking")
@RequiredArgsConstructor
@Tag(name = "Order Tracking", description = "Track carrier shipment of an order")
public class OrderTrackingController {

    private final ShipmentApplicationService shipmentApplicationService;

    @GetMapping
    @Operation(summary = "Get shipment tracking timeline for the buyer's order")
    public ApiResponse<Map<String, Object>> tracking(@PathVariable String orderId,
                                                     @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
                                                     Authentication auth) {
        UUID buyerId;
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            buyerId = CurrentUser.id(auth);
        } else if (headerUserId != null && !headerUserId.isBlank()) {
            buyerId = UUID.fromString(headerUserId.trim());
        } else {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN, "Authentication required");
        }
        return ApiResponse.ok(shipmentApplicationService.getBuyerTracking(buyerId, orderId), MDC.get(TraceIdFilter.MDC_KEY));
    }
}

