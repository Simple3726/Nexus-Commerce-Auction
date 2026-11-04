package com.nexus.commerce.application.dto.realestate;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class PropertyTransactionListItemResponse {

    private String transactionId;
    private String propertyTitle;
    private BigDecimal totalValue;
    private BigDecimal depositPaid;
    private String currentStage;
    private String sellerName;
    private Instant updatedAt;
}

