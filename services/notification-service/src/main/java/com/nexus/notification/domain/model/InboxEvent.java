package com.nexus.notification.domain.model;

import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InboxEvent {
    private UUID eventId;
    private String eventType;
    private String sourceService;
    private String payload;
    private String traceId;
    private String status; // RECEIVED, PROCESSED, FAILED
    private int retryCount;
    private String lastError;
    private Instant receivedAt;
    private Instant processedAt;
}
