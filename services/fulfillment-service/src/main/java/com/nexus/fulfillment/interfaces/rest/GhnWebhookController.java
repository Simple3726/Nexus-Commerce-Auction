package com.nexus.fulfillment.interfaces.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.service.ShipmentService;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import com.nexus.fulfillment.infrastructure.ghn.GhnProperties;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * GHN order-status webhook. Register in GHN Developer Portal -> Cau hinh webhook -> tab Order.
 * Optionally protect with a custom header "X-Ghn-Webhook-Token" (set ghn.webhook-token).
 * Always answers 2xx for known/unknown orders to avoid pointless GHN retries; 5xx only on internal failure.
 */
@RestController
@RequestMapping("/api/v1/public/shipping/ghn")
@Slf4j
public class GhnWebhookController {

    private final ShipmentService shipmentService;
    private final GhnProperties props;

    public GhnWebhookController(ShipmentService shipmentService, GhnProperties props) {
        this.shipmentService = shipmentService;
        this.props = props;
    }

    @PostMapping("/webhook")
    public Map<String, Object> webhook(@RequestHeader(value = "X-Ghn-Webhook-Token", required = false) String token,
                                       @RequestBody JsonNode payload) {
        String expected = props.webhookToken();
        if (expected != null && !expected.isBlank() && !expected.equals(token)) {
            throw new BusinessException(FulfillmentErrorCode.WEBHOOK_UNAUTHORIZED);
        }
        boolean handled = shipmentService.handleWebhook(payload);
        return Map.of("success", true, "handled", handled);
    }
}

