package com.nexus.commerce.infrastructure.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Data
@Configuration
@ConfigurationProperties(prefix = "vnpay")
public class VnPayProperties {

    private String tmnCode = "VNPAYTEST";
    private String hashSecret = "23456789ABCDEF0123456789ABCDEF01";
    private String payUrl = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
    private String returnUrl = "http://localhost:8083/api/v1/payments/vnpay/return";
    private String frontendReturnUrl = "http://localhost:5173/payment/result";
    private String version = "2.1.0";
    private String command = "pay";
    private String currCode = "VND";
}
