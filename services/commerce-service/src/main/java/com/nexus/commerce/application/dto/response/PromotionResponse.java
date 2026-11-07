package com.nexus.commerce.application.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PromotionResponse {
    private String id;
    private String code;
    private String name;
    private String discountType;
    private BigDecimal discountValue;
    private String discountLabel;
    private String minSpend;
    private String maxCap;
    private BigDecimal minSpendValue;
    private BigDecimal maxCapValue;
    private Integer used;
    private Integer limit;
    private Double usagePct;
    private String status;
    private String dateRange;
    private String scope;
    private List<String> categories;
    private String targetAudience;
    private Instant createdAt;
    private Instant updatedAt;
}

