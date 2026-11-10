package com.nexus.commerce.application.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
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
@JsonInclude(JsonInclude.Include.NON_NULL)
public class PromotionResponse {
    private String id;
    private String code;
    private String name;
    private String description;
    private String creatorRole;
    private String sellerId;
    private String storeId;
    private String discountType;
    private BigDecimal discountValue;
    private String discountLabel;
    private String minSpend;
    private String maxCap;
    private BigDecimal minSpendValue;
    private BigDecimal maxCapValue;
    private BigDecimal minOrderValue;
    private BigDecimal maxDiscountAmount;
    private Integer used;
    private Integer usedCount;
    private Integer limit;
    private Integer usageLimitTotal;
    private Integer usageLimitPerUser;
    private Double usagePct;
    private Boolean isPublic;
    private String status;
    private String dateRange;
    private String startDate;
    private String endDate;
    private String startTime;
    private String endTime;
    private String scope;
    private String scopeType;
    private String scopeLabel;
    private List<String> categories;
    private List<String> categoryIds;
    private Object targetProducts;
    private Object shippingOptions;
    private String targetAudience;
    private String audience;
    private Instant createdAt;
    private Instant updatedAt;
}
