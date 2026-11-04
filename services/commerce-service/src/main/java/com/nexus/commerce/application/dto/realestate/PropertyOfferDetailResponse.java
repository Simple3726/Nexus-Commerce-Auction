package com.nexus.commerce.application.dto.realestate;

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
public class PropertyOfferDetailResponse {

    private String offerId;
    private String propertyId;
    private String propertyTitle;
    private BigDecimal listedPrice;
    private BigDecimal currentPrice;
    private String status;
    private String paymentPlan;
    private String contingencies;
    private String validUntil;
    private List<NegotiationLogDto> negotiationLogs;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class NegotiationLogDto {
        private String actorRole;
        private BigDecimal proposedPrice;
        private String message;
        private Instant createdAt;
    }
}

