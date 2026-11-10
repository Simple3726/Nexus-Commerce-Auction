package com.nexus.commerce.application.dto;

import com.nexus.commerce.domain.model.PaymentProvider;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentInitiateRequest {

    @NotNull(message = "orderId is required")
    private UUID orderId;

    @Builder.Default
    private PaymentProvider provider = PaymentProvider.VNPAY;

    private BigDecimal amount;
}
