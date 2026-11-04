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
public class CreatePropertyOfferRequest {

    @NotBlank(message = "propertyId is required")
    private String propertyId;

    private String propertyTitle;

    private BigDecimal listedPrice;

    @NotNull(message = "offeredPrice is required")
    private BigDecimal offeredPrice;

    private String paymentPlan;

    private String contingencies;

    private String validUntil;

    private String message;
}

