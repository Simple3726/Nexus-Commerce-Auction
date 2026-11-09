package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.InternalCommerceEventRequest;
import com.nexus.commerce.application.service.AuctionOrderEventHandlerService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;
import jakarta.validation.Valid;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal REST Controller nhận sự kiện miền từ {@code auction-service}
 * ({@code auction.settled.v1}, {@code auction.cancelled.v1}, {@code auction.payment.timeout.v1}).
 */
@RestController
@RequestMapping("/api/v1/internal")
@RequiredArgsConstructor
public class InternalCommerceEventController {

    private final AuctionOrderEventHandlerService eventHandlerService;

    @Value("${nexus.internal.token:nexus-internal-secret-token}")
    private String internalToken;

    @PostMapping("/events")
    public ResponseEntity<Map<String, Object>> ingestEvent(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @Valid @RequestBody InternalCommerceEventRequest request
    ) {
        if (token == null || !token.equals(internalToken)) {
            throw new BusinessException(CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN, "Invalid internal token");
        }

        boolean processedNow = eventHandlerService.processEvent(request);
        return ResponseEntity.ok(Map.of(
                "status", processedNow ? "PROCESSED" : "ALREADY_PROCESSED",
                "eventId", request.eventId()
        ));
    }
}
