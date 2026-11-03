package com.nexus.commerce.application.dto;

import com.nexus.commerce.domain.model.PaymentStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TransactionStatusResult {

    private String providerRef;
    private PaymentStatus status;
    private BigDecimal amount;
    private Instant paidAt;
    private Map<String, Object> rawResponse;
}
