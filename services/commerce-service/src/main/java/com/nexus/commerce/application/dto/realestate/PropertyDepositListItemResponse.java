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
public class PropertyDepositListItemResponse {

    private String depositId;
    private String offerId;
    private String propertyTitle;
    private BigDecimal agreedPrice;
    private BigDecimal depositAmount;
    private String paymentMethod;
    private String status;
    private Instant paidAt;
}

