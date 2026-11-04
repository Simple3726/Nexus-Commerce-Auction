package com.nexus.commerce.application.dto.realestate;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public class CreateDepositRequest {

    private String offerId;

    @NotBlank(message = "propertyId is required")
    private String propertyId;

    private String propertyTitle;

    private BigDecimal agreedPrice;

    @NotNull(message = "depositAmount is required")
    private BigDecimal depositAmount;

    private String paymentMethod;

    private Boolean agreedTerms;
}

