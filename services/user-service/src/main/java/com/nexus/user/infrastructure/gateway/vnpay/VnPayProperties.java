package com.nexus.user.infrastructure.gateway.vnpay;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.validation.annotation.Validated;

@Data
@Validated
@Configuration
@ConfigurationProperties(prefix = "vnpay")
public class VnPayProperties {

    @NotBlank(message = "vnpay.tmn-code must be configured")
    private String tmnCode = "BJH2AY8O";

    @NotBlank(message = "vnpay.hash-secret must be configured")
    private String hashSecret = "NBQWNRTTJIMUFFWMBJTWTFJVYHJOYXFZ";

    @NotBlank(message = "vnpay.pay-url must be configured")
    private String payUrl = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";

    @NotBlank(message = "vnpay.wallet-return-url must be configured")
    private String walletReturnUrl = "http://localhost:8081/api/v1/wallets/top-up/vnpay-return";

    private String frontendReturnUrl = "http://localhost:5173/wallet/top-up-result";

    private String version = "2.1.0";
    private String command = "pay";
    private String currCode = "VND";
}

