package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.PaymentDetailResponse;
import com.nexus.commerce.application.dto.PaymentInitiateRequest;
import com.nexus.commerce.application.dto.PaymentInitiateResponse;
import com.nexus.commerce.application.dto.PaymentReturnResponse;
import com.nexus.commerce.application.dto.VnPayIpnResponse;
import com.nexus.commerce.application.service.PaymentService;
import com.nexus.commerce.application.service.PaymentWebhookService;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.infrastructure.config.VnPayProperties;
import com.nexus.common.api.ApiResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class PaymentControllerTest {

    private StubPaymentService paymentService;
    private StubPaymentWebhookService webhookService;
    private VnPayProperties properties;
    private PaymentController controller;

    @BeforeEach
    void setUp() {
        paymentService = new StubPaymentService();
        webhookService = new StubPaymentWebhookService();
        properties = new VnPayProperties();
        properties.setFrontendReturnUrl("http://localhost:5173/payment/result");

        controller = new PaymentController(paymentService, webhookService, properties);
    }

    @Test
    @DisplayName("initiatePayment: Returns 200 ApiResponse with initiate metadata")
    void shouldInitiatePayment() {
        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(UUID.randomUUID())
                .provider(PaymentProvider.VNPAY)
                .build();

        MockHttpServletRequest httpRequest = new MockHttpServletRequest();
        httpRequest.setRemoteAddr("192.168.1.100");

        ApiResponse<PaymentInitiateResponse> response = controller.initiatePayment(
                request,
                UUID.randomUUID().toString(),
                null,
                httpRequest
        );

        assertThat(response.success()).isTrue();
        assertThat(response.data()).isNotNull();
        assertThat(response.data().getPaymentUrl()).contains("vnpayment.vn");
        assertThat(response.data().getProviderRef()).isEqualTo("ORD-101_A1");
    }

    @Test
    @DisplayName("getPaymentById: Returns payment details")
    void shouldGetPaymentById() {
        UUID paymentId = UUID.randomUUID();
        ApiResponse<PaymentDetailResponse> response = controller.getPaymentById(paymentId, null, null);

        assertThat(response.success()).isTrue();
        assertThat(response.data()).isNotNull();
        assertThat(response.data().getPaymentId()).isEqualTo(paymentId);
    }

    @Test
    @DisplayName("handleVnPayReturn: Redirects 302 to Frontend with query params")
    void shouldRedirectToFrontendOnReturn() {
        Map<String, String> queryParams = new HashMap<>();
        queryParams.put("vnp_TxnRef", "ORD-101_A1");
        queryParams.put("vnp_ResponseCode", "00");

        ResponseEntity<Void> response = controller.handleVnPayReturn(queryParams);

        assertThat(response.getStatusCode().value()).isEqualTo(302);
        assertThat(response.getHeaders().getLocation()).isNotNull();
        assertThat(response.getHeaders().getLocation().toString()).contains("http://localhost:5173/payment/result");
        assertThat(response.getHeaders().getLocation().toString()).contains("orderNumber=ORD-101");
        assertThat(response.getHeaders().getLocation().toString()).contains("success=true");
    }

    private static class StubPaymentService implements PaymentService {
        @Override
        public PaymentInitiateResponse initiatePayment(PaymentInitiateRequest request, UUID currentUserId, String clientIp) {
            return PaymentInitiateResponse.builder()
                    .paymentId(UUID.randomUUID())
                    .orderId(request.getOrderId())
                    .provider(PaymentProvider.VNPAY)
                    .providerRef("ORD-101_A1")
                    .paymentUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html")
                    .expiresAt(Instant.now())
                    .attemptNo(1)
                    .build();
        }

        @Override
        public PaymentDetailResponse getPaymentById(UUID paymentId, UUID currentUserId) {
            return PaymentDetailResponse.builder()
                    .paymentId(paymentId)
                    .amount(new BigDecimal("100000.00"))
                    .status(PaymentStatus.SUCCEEDED)
                    .build();
        }

        @Override
        public PaymentDetailResponse getLatestPaymentByOrderId(UUID orderId, UUID currentUserId) {
            return null;
        }
    }

    private static class StubPaymentWebhookService implements PaymentWebhookService {
        @Override
        public VnPayIpnResponse handleVnPayIpn(Map<String, String> queryParams) {
            return null;
        }

        @Override
        public PaymentReturnResponse handleVnPayReturn(Map<String, String> queryParams) {
            return PaymentReturnResponse.builder()
                    .orderId(UUID.randomUUID())
                    .orderNumber("ORD-101")
                    .providerRef("ORD-101_A1")
                    .amount(new BigDecimal("100000.00"))
                    .status(PaymentStatus.SUCCEEDED)
                    .success(true)
                    .responseCode("00")
                    .message("Success")
                    .build();
        }
    }
}

