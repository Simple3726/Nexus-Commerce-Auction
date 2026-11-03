package com.nexus.commerce.domain.event;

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
public class OrderPaidEvent {

    private UUID eventId;
    private UUID orderId;
    private String orderNumber;
    private UUID buyerId;
    private BigDecimal totalAmount;
    private String currency;
    private String paymentMethod;
    private String providerRef;
    private Instant paidAt;
    private String traceId;
}
