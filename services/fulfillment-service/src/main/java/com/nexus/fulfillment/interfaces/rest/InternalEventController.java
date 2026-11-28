package com.nexus.fulfillment.interfaces.rest;

import com.nexus.fulfillment.application.dto.InternalEventRequest;
import com.nexus.fulfillment.application.service.InventoryService;
import com.nexus.fulfillment.application.service.ProductVariantCreatedEventListener;
import com.nexus.fulfillment.infrastructure.config.FulfillmentInternalAuth;
import jakarta.annotation.PostConstruct;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/internal")
public class InternalEventController {

    private final ProductVariantCreatedEventListener eventListener;
    private final InventoryService inventoryService;
    private final String internalApiToken;
    private final Environment environment;

    public InternalEventController(
            ProductVariantCreatedEventListener eventListener,
            InventoryService inventoryService,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalApiToken
    ) {
        this(eventListener, inventoryService, internalApiToken, null);
    }

    @Autowired
    public InternalEventController(
            ProductVariantCreatedEventListener eventListener,
            InventoryService inventoryService,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalApiToken,
            @Autowired(required = false) Environment environment
    ) {
        this.eventListener = eventListener;
        this.inventoryService = inventoryService;
        this.internalApiToken = internalApiToken;
        this.environment = environment;
    }

    @PostConstruct
    void validateConfig() {
        FulfillmentInternalAuth.validateProdConfiguration(environment, internalApiToken);
    }

    @PostMapping("/events")
    public ResponseEntity<Map<String, Object>> ingestEvent(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @Valid @RequestBody InternalEventRequest request
    ) {
        FulfillmentInternalAuth.requireValidToken(token, internalApiToken);

        String eventType = request.getEventType();
        if ("order.paid.v1".equals(eventType) || "order.paid".equals(eventType)) {
            inventoryService.handleOrderPaidEvent(request);
        } else if ("order.cancelled.v1".equals(eventType) || "order.cancelled".equals(eventType)
                || "order.refunded.v1".equals(eventType) || "order.refunded".equals(eventType)) {
            inventoryService.handleOrderCancelledEvent(request);
        } else if ("auction.cancelled.v1".equals(eventType) || "auction.cancelled".equals(eventType)) {
            inventoryService.handleAuctionCancelledEvent(request);
        } else if ("auction.failed.v1".equals(eventType) || "auction.failed".equals(eventType)) {
            inventoryService.handleAuctionFailedEvent(request);
        } else if ("auction.payment.timeout.v1".equals(eventType)) {
            inventoryService.handleAuctionPaymentTimeoutEvent(request);
        } else if ("auction.completed.v1".equals(eventType) || "auction.completed".equals(eventType)) {
            inventoryService.handleAuctionCompletedEvent(request);
        } else {
            eventListener.onEvent(request);
        }

        return ResponseEntity.ok(Map.of(
                "status", "ACCEPTED",
                "eventId", request.getEventId()
        ));
    }

    @PostMapping("/inventory/reservations")
    public ResponseEntity<Map<String, Object>> createReservation(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestBody(required = false) Map<String, Object> request
    ) {
        FulfillmentInternalAuth.requireValidToken(token, internalApiToken);

        return ResponseEntity.ok(inventoryService.createReservation(request));
    }

    @PostMapping("/inventory/reservations/{id}/commit")
    public ResponseEntity<Map<String, Object>> commitReservation(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable String id,
            @RequestBody(required = false) Map<String, Object> request
    ) {
        FulfillmentInternalAuth.requireValidToken(token, internalApiToken);
        return ResponseEntity.ok(inventoryService.commitReservation(id, request));
    }

    @PostMapping("/inventory/reservations/{id}/release")
    public ResponseEntity<Map<String, Object>> releaseReservation(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @PathVariable String id,
            @RequestBody(required = false) Map<String, Object> request
    ) {
        FulfillmentInternalAuth.requireValidToken(token, internalApiToken);
        return ResponseEntity.ok(inventoryService.releaseReservation(id, request));
    }
}
