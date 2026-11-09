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
public class OrderStatusHistory {

    private UUID historyId;
    private UUID orderId;
    private String oldStatus;
    private String newStatus;
    private UUID changedBy;
    private String actorRole;
    private Instant changedAt;
    private String note;
}
