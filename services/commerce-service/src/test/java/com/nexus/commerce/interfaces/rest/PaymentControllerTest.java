package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.PaymentDetailResponse;
import com.nexus.commerce.application.dto.PaymentInitiateRequest;
import com.nexus.commerce.application.dto.PaymentInitiateResponse;
import com.nexus.commerce.application.dto.PaymentReturnResponse;
import com.nexus.commerce.application.dto.VnPayIpnResponse;
import com.nexus.commerce.application.service.PaymentService;
import com.nexus.commerce.application.service.PaymentWebhookService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.infrastructure.config.VnPayProperties;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PaymentControllerTest {

    private StubPaymentService paymentService;
    private StubPaymentWebhookService webhookService;
    private VnPayProperties properties;
    private PaymentController controller;
    private UUID authenticatedUserId;
    private Authentication jwtAuth;

    @BeforeEach
    void setUp() {
        paymentService = new StubPaymentService();
        webhookService = new StubPaymentWebhookService();
        properties = new VnPayProperties();
        properties.setFrontendReturnUrl("https://nexus.vn/payment/result");

        controller = new PaymentController(paymentService, webhookService, properties);

        authenticatedUserId = UUID.randomUUID();
        Jwt jwt = Jwt.withTokenValue("mock-jwt-token")
                .header("alg", "RS256")
                .subject(authenticatedUserId.toString())
                .claim("role", "BUYER")
                .build();
        jwtAuth = new JwtAuthenticationToken(jwt);
    }

    @Test
    @DisplayName("initiatePayment: Extracts userId from JWT and returns 200 ApiResponse")
    void shouldInitiatePaymentWithJwt() {
        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(UUID.randomUUID())
                .provider(PaymentProvider.VNPAY)
                .build();

        MockHttpServletRequest httpRequest = new MockHttpServletRequest();
        httpRequest.setRemoteAddr("192.168.1.100");

        ApiResponse<PaymentInitiateResponse> response = controller.initiatePayment(
                request,
                jwtAuth,
                httpRequest
        );

        assertThat(response.success()).isTrue();
        assertThat(response.data()).isNotNull();
        assertThat(response.data().getPaymentUrl()).contains("vnpayment.vn");
        assertThat(response.data().getProviderRef()).isEqualTo("ORD-101_A1");
        assertThat(paymentService.lastUserId).isEqualTo(authenticatedUserId);
    }

    @Test
    @DisplayName("initiatePayment: Rejects unauthenticated request without valid JWT")
    void shouldRejectUnauthenticatedInitiatePayment() {
        PaymentInitiateRequest request = PaymentInitiateRequest.builder()
                .orderId(UUID.randomUUID())
                .provider(PaymentProvider.VNPAY)
                .build();

        MockHttpServletRequest httpRequest = new MockHttpServletRequest();

        assertThatThrownBy(() -> controller.initiatePayment(request, null, httpRequest))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", CommerceErrorCode.COMMERCE_ORDER_FORBIDDEN);
    }

    @Test
    @DisplayName("getPaymentById: Extracts userId from JWT and returns payment details")
    void shouldGetPaymentById() {
        UUID paymentId = UUID.randomUUID();
        ApiResponse<PaymentDetailResponse> response = controller.getPaymentById(paymentId, jwtAuth);

        assertThat(response.success()).isTrue();
        assertThat(response.data()).isNotNull();
        assertThat(response.data().getPaymentId()).isEqualTo(paymentId);
        assertThat(paymentService.lastUserId).isEqualTo(authenticatedUserId);
    }

    @Test
    @DisplayName("handleVnPayReturn: Redirects 302 to configured Frontend URL with query params")
    void shouldRedirectToFrontendOnReturn() {
        Map<String, String> queryParams = new HashMap<>();
        queryParams.put("vnp_TxnRef", "ORD-101_A1");
        queryParams.put("vnp_ResponseCode", "00");

        ResponseEntity<Void> response = controller.handleVnPayReturn(queryParams);

        assertThat(response.getStatusCode().value()).isEqualTo(302);
        assertThat(response.getHeaders().getLocation()).isNotNull();
        assertThat(response.getHeaders().getLocation().toString()).contains("https://nexus.vn/payment/result");
        assertThat(response.getHeaders().getLocation().toString()).contains("orderNumber=ORD-101");
        assertThat(response.getHeaders().getLocation().toString()).contains("success=true");
    }

    @Test
    @DisplayName("handleVnPayReturn: Fails fast when frontendReturnUrl is not configured instead of falling back to localhost")
    void shouldFailWhenFrontendReturnUrlNotConfigured() {
        properties.setFrontendReturnUrl("   ");

        Map<String, String> queryParams = Map.of("vnp_TxnRef", "ORD-101_A1", "vnp_ResponseCode", "00");

        assertThatThrownBy(() -> controller.handleVnPayReturn(queryParams))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("vnpay.frontend-return-url");
    }

    @Test
    @DisplayName("handleVnPayIpn: Delegates to paymentWebhookService and returns response")
    void shouldHandleVnPayIpn() {
        Map<String, String> queryParams = Map.of("vnp_TxnRef", "ORD-101_A1", "vnp_ResponseCode", "00");

        ResponseEntity<VnPayIpnResponse> response = controller.handleVnPayIpn(queryParams);

        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getRspCode()).isEqualTo("00");
        assertThat(webhookService.lastIpnParams).isEqualTo(queryParams);
    }

    private static class StubPaymentService implements PaymentService {
        UUID lastUserId;

        @Override
        public PaymentInitiateResponse initiatePayment(PaymentInitiateRequest request, UUID currentUserId, String clientIp) {
            this.lastUserId = currentUserId;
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
            this.lastUserId = currentUserId;
            return PaymentDetailResponse.builder()
                    .paymentId(paymentId)
                    .amount(new BigDecimal("100000.00"))
                    .status(PaymentStatus.SUCCEEDED)
                    .build();
        }

        @Override
        public PaymentDetailResponse getLatestPaymentByOrderId(UUID orderId, UUID currentUserId) {
            this.lastUserId = currentUserId;
            return null;
        }
    }

    private static class StubPaymentWebhookService implements PaymentWebhookService {
        Map<String, String> lastIpnParams;

        @Override
        public VnPayIpnResponse handleVnPayIpn(Map<String, String> queryParams) {
            this.lastIpnParams = queryParams;
            return VnPayIpnResponse.builder()
                    .rspCode("00")
                    .message("Confirm Success")
                    .build();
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
