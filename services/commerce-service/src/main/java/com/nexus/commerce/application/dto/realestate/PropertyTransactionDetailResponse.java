package com.nexus.commerce.application.dto.realestate;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class PropertyTransactionDetailResponse {

    private String transactionId;
    private String currentStage;
    private List<String> stages;
    private BigDecimal totalValue;
    private BigDecimal depositPaid;
    private PropertyDetailDto property;
    private PartyDetailDto buyer;
    private PartyDetailDto seller;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class PropertyDetailDto {
        private String id;
        private String title;
        private String legalStatus;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class PartyDetailDto {
        private String id;
        private String fullName;
        private boolean verified;
    }
}

