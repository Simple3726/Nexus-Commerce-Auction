package com.nexus.commerce.application.dto;

import com.nexus.commerce.domain.model.PaymentStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentReturnResponse {

    private UUID orderId;
    private String orderNumber;
    private String providerRef;
    private BigDecimal amount;
    private PaymentStatus status;
    private boolean success;
    private String responseCode;
    private String message;
}

