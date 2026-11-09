package com.nexus.commerce.application.dto.realestate;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class PropertyDepositDetailResponse {

    private String depositId;
    private String offerId;
    private PropertyInfoDto property;
    private BigDecimal agreedPrice;
    private BigDecimal depositAmount;
    private String paymentMethod;
    private UUID orderId;
    private UUID paymentId;
    private String paymentUrl;
    private String status;
    private String receiptQrUrl;
    private String transactionRef;
    private String transactionId;
    private Instant paidAt;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class PropertyInfoDto {
        private String id;
        private String title;
    }
}

