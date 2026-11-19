package com.nexus.notification.interfaces.rest;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.application.dto.InternalEventRequest;
import com.nexus.notification.application.port.EventIngestionUseCase;
import com.nexus.notification.domain.exception.NotificationErrorCode;
import com.nexus.notification.infrastructure.security.InternalTokenAuthenticationFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/internal")
@Tag(name = "Internal Event Ingestion", description = "Cross-service Transactional Outbox Relay Ingestion API")
public class InternalEventController {

    private final EventIngestionUseCase eventIngestionUseCase;
    private final String internalApiToken;

    public InternalEventController(
            EventIngestionUseCase eventIngestionUseCase,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalApiToken
    ) {
        this.eventIngestionUseCase = eventIngestionUseCase;
        this.internalApiToken = internalApiToken;
    }

    @PostMapping("/events")
    @Operation(summary = "Ingest domain events from other microservices into Transactional Inbox")
    public ResponseEntity<Map<String, Object>> ingestEvent(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @Valid @RequestBody InternalEventRequest request
    ) {
        if (!InternalTokenAuthenticationFilter.isTokenValid(token, internalApiToken)) {
            throw new BusinessException(NotificationErrorCode.INVALID_INTERNAL_TOKEN);
        }

        eventIngestionUseCase.ingest(request);
        return ResponseEntity.ok(Map.of(
                "status", "ACCEPTED",
                "eventId", request.getEventId()
        ));
    }
}
