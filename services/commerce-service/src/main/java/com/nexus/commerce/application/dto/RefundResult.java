package com.nexus.commerce.application.dto;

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
public class RefundResult {

    private boolean isSuccess;
    private String providerRef;
    private BigDecimal refundAmount;
    private String message;
    private Map<String, Object> rawResponse;
}
