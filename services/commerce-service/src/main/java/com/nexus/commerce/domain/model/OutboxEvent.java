package com.nexus.commerce.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OutboxEvent {

    private UUID id;
    private String eventType;
    private String aggregateType;
    private UUID aggregateId;
    private String payload;
    private String traceId;
    @Builder.Default
    private int retryCount = 0;
    private String lastError;
    private Instant createdAt;
    private Instant publishedAt;

    public boolean isPublished() {
        return publishedAt != null;
    }
}
