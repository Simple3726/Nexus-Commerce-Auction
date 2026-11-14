package com.nexus.commerce.infrastructure.config;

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
    private String tmnCode;

    @NotBlank(message = "vnpay.hash-secret must be configured")
    private String hashSecret;

    @NotBlank(message = "vnpay.pay-url must be configured")
    private String payUrl;

    @NotBlank(message = "vnpay.return-url must be configured")
    private String returnUrl;

    @NotBlank(message = "vnpay.frontend-return-url must be configured")
    private String frontendReturnUrl;

    private String version = "2.1.0";
    private String command = "pay";
    private String currCode = "VND";
}
