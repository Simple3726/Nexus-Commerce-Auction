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
public class PropertyOfferListItemResponse {

    private String offerId;
    private PropertySummaryDto property;
    private BigDecimal currentOfferedPrice;
    private BigDecimal lastCounterPrice;
    private String status;
    private Instant updatedAt;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class PropertySummaryDto {
        private String id;
        private String title;
        private BigDecimal listedPrice;
    }
}

