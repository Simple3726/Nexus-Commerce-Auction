package com.nexus.commerce.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Invoice {

    private UUID invoiceId;
    private UUID orderId;
    private String invoiceNumber;
    private BigDecimal amount;
    @Builder.Default
    private String currency = "VND";
    @Builder.Default
    private BigDecimal taxAmount = BigDecimal.ZERO;
    private String billingInfo;
    @Builder.Default
    private InvoiceStatus status = InvoiceStatus.DRAFT;
    private String documentUrl;
    private Instant issuedAt;
    private Instant createdAt;
    private Instant updatedAt;
}
