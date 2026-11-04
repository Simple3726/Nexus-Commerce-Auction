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
public class DepositPaymentOrderResponse {

    private String depositId;
    private UUID orderId;
    private UUID paymentId;
    private String provider;
    private String paymentUrl;
    private String qrDataUrl;
    private BankInfoDto bankInfo;
    private BigDecimal amount;
    private String transferCode;
    private Instant expiresAt;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class BankInfoDto {
        private String bankName;
        private String accountNo;
        private String accountName;
    }
}

