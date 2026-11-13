package com.nexus.fulfillment.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public record InventoryAuditLogDto(
        UUID id,
        UUID auditId,
        UUID skuId,
        UUID productId,
        String sku,
        String skuCode,
        String productName,
        String movementType,
        Integer previousStock,
        Integer quantityBefore,
        Integer newStock,
        Integer quantityAfter,
        Integer change,
        Integer delta,
        Integer quantityDelta,
        String reason,
        String notes,
        String note,
        String user,
        String actorName,
        Instant timestamp,
        Instant createdAt
) {}
