package com.nexus.commerce.infrastructure.gateway.vnpay;

import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.dto.WebhookVerificationResult;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.infrastructure.config.VnPayProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class VnPayGatewayAdapterTest {

    private VnPayProperties properties;
    private VnPayGatewayAdapter adapter;

    @BeforeEach
    void setUp() {
        properties = new VnPayProperties();
        properties.setTmnCode("VNPAYTEST");
        properties.setHashSecret("23456789ABCDEF0123456789ABCDEF01");
        properties.setPayUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html");
        properties.setReturnUrl("http://localhost:8083/api/v1/payments/vnpay/return");

        adapter = new VnPayGatewayAdapter(properties);
    }

    @Test
    @DisplayName("getProvider: Should return VNPAY provider")
    void shouldReturnVnPayProvider() {
        assertThat(adapter.getProvider()).isEqualTo(PaymentProvider.VNPAY);
    }

    @Test
    @DisplayName("createPaymentSession: Should generate valid VNPAY payment URL with secure hash")
    void shouldCreatePaymentSessionUrl() {
        Payment payment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(UUID.randomUUID())
                .amount(new BigDecimal("250000.00")) // 250,000 VND
                .attemptNo(1)
                .status(PaymentStatus.PENDING)
                .build();

        PaymentSessionResult result = adapter.createPaymentSession(payment, "NEXUS-ORD-1001", "127.0.0.1");

        assertThat(result).isNotNull();
        assertThat(result.getProvider()).isEqualTo(PaymentProvider.VNPAY);
        assertThat(result.getProviderRef()).isEqualTo("NEXUS-ORD-1001_1");
        assertThat(result.getPaymentUrl()).startsWith("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?");
        assertThat(result.getPaymentUrl()).contains("vnp_Amount=25000000"); // 250000 * 100
        assertThat(result.getPaymentUrl()).contains("vnp_TmnCode=VNPAYTEST");
        assertThat(result.getPaymentUrl()).contains("vnp_SecureHash=");
        assertThat(result.getExpiresAt()).isNotNull();
    }

    @Test
    @DisplayName("createPaymentSession: Should omit vnp_BankCode when method is HOSTED_CHECKOUT")
    void shouldOmitBankCodeWhenMethodIsHostedCheckout() {
        Payment payment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(UUID.randomUUID())
                .amount(new BigDecimal("250000.00"))
                .method("HOSTED_CHECKOUT")
                .attemptNo(1)
                .status(PaymentStatus.PENDING)
                .build();

        PaymentSessionResult result = adapter.createPaymentSession(payment, "NEXUS-ORD-1001", "127.0.0.1");

        assertThat(result).isNotNull();
        assertThat(result.getPaymentUrl()).doesNotContain("vnp_BankCode=");
    }

    @Test
    @DisplayName("createPaymentSession: Should include vnp_BankCode when method is a specific bank code")
    void shouldIncludeBankCodeWhenMethodIsSpecificBank() {
        Payment payment = Payment.builder()
                .paymentId(UUID.randomUUID())
                .orderId(UUID.randomUUID())
                .amount(new BigDecimal("250000.00"))
                .method("NCB")
                .attemptNo(1)
                .status(PaymentStatus.PENDING)
                .build();

        PaymentSessionResult result = adapter.createPaymentSession(payment, "NEXUS-ORD-1001", "127.0.0.1");

        assertThat(result).isNotNull();
        assertThat(result.getPaymentUrl()).contains("vnp_BankCode=NCB");
    }

    @Test
    @DisplayName("verifyWebhook: Should verify successfully with code 00")
    void shouldVerifyWebhookSuccess() {
        Map<String, String> queryParams = new HashMap<>();
        queryParams.put("vnp_Amount", "25000000");
        queryParams.put("vnp_BankCode", "NCB");
        queryParams.put("vnp_Command", "pay");
        queryParams.put("vnp_OrderInfo", "Thanh toan don hang #NEXUS-ORD-1001");
        queryParams.put("vnp_PayDate", "20261102143000");
        queryParams.put("vnp_ResponseCode", "00");
        queryParams.put("vnp_TmnCode", "VNPAYTEST");
        queryParams.put("vnp_TransactionNo", "14567890");
        queryParams.put("vnp_TransactionStatus", "00");
        queryParams.put("vnp_TxnRef", "NEXUS-ORD-1001_1");

        String hashData = VnPayCryptoUtils.buildHashData(queryParams);
        String secureHash = VnPayCryptoUtils.hmacSha512(properties.getHashSecret(), hashData);
        queryParams.put("vnp_SecureHash", secureHash);

        WebhookVerificationResult result = adapter.verifyWebhook(queryParams);

        assertThat(result.isValid()).isTrue();
        assertThat(result.isSuccess()).isTrue();
        assertThat(result.getAmount()).isEqualByComparingTo(new BigDecimal("250000"));
        assertThat(result.getOrderNumber()).isEqualTo("NEXUS-ORD-1001");
        assertThat(result.getProviderEventId()).isEqualTo("14567890");
        assertThat(result.getResponseCode()).isEqualTo("00");
    }

    @Test
    @DisplayName("verifyWebhook: Should fail when customer cancels (code 24)")
    void shouldHandleFailedWebhook() {
        Map<String, String> queryParams = new HashMap<>();
        queryParams.put("vnp_Amount", "25000000");
        queryParams.put("vnp_ResponseCode", "24"); // Khách hàng hủy giao dịch
        queryParams.put("vnp_TransactionStatus", "02");
        queryParams.put("vnp_TxnRef", "NEXUS-ORD-1001_1");

        String hashData = VnPayCryptoUtils.buildHashData(queryParams);
        String secureHash = VnPayCryptoUtils.hmacSha512(properties.getHashSecret(), hashData);
        queryParams.put("vnp_SecureHash", secureHash);

        WebhookVerificationResult result = adapter.verifyWebhook(queryParams);

        assertThat(result.isValid()).isTrue();
        assertThat(result.isSuccess()).isFalse();
        assertThat(result.getResponseCode()).isEqualTo("24");
    }
}
