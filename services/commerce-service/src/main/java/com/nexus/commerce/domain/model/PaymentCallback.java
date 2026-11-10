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
public class PaymentCallback {

    private UUID callbackId;
    private UUID paymentId;
    private String provider;
    private String providerEventId;
    private String eventType;
    private String payload;
    private Instant receivedAt;
    private Instant processedAt;
    private String processError;

    public boolean isProcessed() {
        return processedAt != null;
    }
}
