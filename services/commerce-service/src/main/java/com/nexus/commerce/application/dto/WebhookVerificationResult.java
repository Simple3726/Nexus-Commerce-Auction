package com.nexus.commerce.application.dto;

import com.nexus.commerce.domain.model.PaymentProvider;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WebhookVerificationResult {

    private boolean isValid;
    private boolean isSuccess;
    private PaymentProvider provider;
    private String providerEventId;
    private String transactionNo;
    private String providerRef;
    private BigDecimal amount;
    private String responseCode;
    private String transactionStatus;
    private String orderNumber;
    private String bankCode;
    private String payDate;
    private String message;
    private Map<String, String> rawPayload;
}
