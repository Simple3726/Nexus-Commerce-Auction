package com.nexus.fulfillment.interfaces.rest;

import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.InternalEventRequest;
import com.nexus.fulfillment.application.service.ProductVariantCreatedEventListener;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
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
}

