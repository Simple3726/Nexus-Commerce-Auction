package com.nexus.auction.interfaces.rest;

import com.nexus.auction.application.service.AuctionInboxEventService;
import com.nexus.auction.interfaces.rest.dto.InternalEventRequest;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Internal REST Controller nhận các sự kiện miền từ {@code commerce-service} và {@code catalog-service}
 * (Transactional Outbox -> Inbox Pattern).
 */
@RestController
@RequestMapping("/api/v1/internal")
public class InternalAuctionEventController {

    private final AuctionInboxEventService inboxEventService;
    private final String internalApiToken;

    public InternalAuctionEventController(
            AuctionInboxEventService inboxEventService,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalApiToken
    ) {
        this.inboxEventService = inboxEventService;
        this.internalApiToken = internalApiToken;
    }

    @PostMapping("/events")
    public ResponseEntity<Map<String, Object>> ingestEvent(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @Valid @RequestBody InternalEventRequest request
    ) {
        if (token == null || !token.equals(internalApiToken)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "status", "UNAUTHORIZED",
                            "message", "Invalid or missing X-Internal-Token"
                    ));
        }

        boolean processedNow = inboxEventService.processEvent(request);
        return ResponseEntity.ok(Map.of(
                "status", processedNow ? "PROCESSED" : "ALREADY_PROCESSED",
                "eventId", request.eventId()
        ));
    }
}
