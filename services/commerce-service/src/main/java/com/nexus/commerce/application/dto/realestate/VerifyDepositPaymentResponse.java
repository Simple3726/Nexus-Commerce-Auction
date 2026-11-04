package com.nexus.commerce.application.dto.realestate;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class VerifyDepositPaymentResponse {

    private String depositId;
    private String status;
    private String transactionRef;
    private String receiptQrUrl;
    private String transactionId;
    private Instant paidAt;
}

