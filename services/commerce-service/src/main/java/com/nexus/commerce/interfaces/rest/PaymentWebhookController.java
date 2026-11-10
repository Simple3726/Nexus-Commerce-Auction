package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.VnPayIpnResponse;
import com.nexus.commerce.application.service.PaymentWebhookService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/v1/payments/webhook")
@RequiredArgsConstructor
public class PaymentWebhookController {

    private final PaymentWebhookService paymentWebhookService;

    /**
     * Endpoint tiếp nhận Webhook IPN từ cổng VNPAY.
     * VNPAY gửi yêu cầu bằng phương thức GET kèm query parameters và yêu cầu phản hồi JSON:
     * {"RspCode": "00", "Message": "Confirm Success"}
     */
    @GetMapping(value = "/vnpay", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<VnPayIpnResponse> handleVnPayIpnGet(@RequestParam Map<String, String> queryParams) {
        log.info("Received VNPAY IPN webhook (GET) with params: {}", queryParams.keySet());
        VnPayIpnResponse response = paymentWebhookService.handleVnPayIpn(queryParams);
        return ResponseEntity.ok(response);
    }

    /**
     * Dự phòng trong trường hợp gateway gửi IPN bằng POST URL-encoded.
     */
    @PostMapping(value = "/vnpay", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<VnPayIpnResponse> handleVnPayIpnPost(@RequestParam Map<String, String> queryParams) {
        log.info("Received VNPAY IPN webhook (POST) with params: {}", queryParams.keySet());
        VnPayIpnResponse response = paymentWebhookService.handleVnPayIpn(queryParams);
        return ResponseEntity.ok(response);
    }
}
