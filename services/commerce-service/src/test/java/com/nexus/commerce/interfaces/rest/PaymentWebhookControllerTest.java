package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.PaymentReturnResponse;
import com.nexus.commerce.application.dto.VnPayIpnResponse;
import com.nexus.commerce.application.service.PaymentWebhookService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class PaymentWebhookControllerTest {

    private StubPaymentWebhookService webhookService;
    private PaymentWebhookController controller;

    @BeforeEach
    void setUp() {
        webhookService = new StubPaymentWebhookService();
        controller = new PaymentWebhookController(webhookService);
    }

    @Test
    @DisplayName("handleVnPayIpnGet: Returns 200 OK with VnPayIpnResponse")
    void shouldHandleVnPayIpnGet() {
        Map<String, String> params = new HashMap<>();
        params.put("vnp_TxnRef", "ORD-1_A1");
        params.put("vnp_ResponseCode", "00");

        ResponseEntity<VnPayIpnResponse> response = controller.handleVnPayIpnGet(params);

        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getRspCode()).isEqualTo("00");
        assertThat(response.getBody().getMessage()).isEqualTo("Confirm Success");
    }

    @Test
    @DisplayName("handleVnPayIpnPost: Returns 200 OK with VnPayIpnResponse")
    void shouldHandleVnPayIpnPost() {
        Map<String, String> params = new HashMap<>();
        params.put("vnp_TxnRef", "ORD-1_A1");
        params.put("vnp_ResponseCode", "00");

        ResponseEntity<VnPayIpnResponse> response = controller.handleVnPayIpnPost(params);

        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getRspCode()).isEqualTo("00");
    }

    private static class StubPaymentWebhookService implements PaymentWebhookService {
        @Override
        public VnPayIpnResponse handleVnPayIpn(Map<String, String> queryParams) {
            return VnPayIpnResponse.success();
        }

        @Override
        public PaymentReturnResponse handleVnPayReturn(Map<String, String> queryParams) {
            return null;
        }
    }
}

