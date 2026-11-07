package com.nexus.fulfillment.application.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Pushes shipment progress to commerce-service so Order.status stays in sync. Failures are logged, never thrown. */
@Component
@Slf4j
public class CommerceOrderNotifier {

    private final RestClient commerce;
    private final String internalToken;

    public CommerceOrderNotifier(@Qualifier("commerceRestClient") RestClient commerceRestClient,
                                 @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken) {
        this.commerce = commerceRestClient;
        this.internalToken = internalToken;
    }

    public void notifyShipment(UUID orderId, String orderStatus, String shipmentStatus, String trackingNumber, String note) {
        Map<String, Object> body = new HashMap<>();
        body.put("orderStatus", orderStatus);
        body.put("shipmentStatus", shipmentStatus);
        body.put("trackingNumber", trackingNumber);
        body.put("carrierCode", "GHN");
        body.put("note", note);
        try {
            commerce.post()
                    .uri("/api/v1/internal/orders/{id}/shipment-status", orderId)
                    .header("X-Internal-Token", internalToken)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception ex) {
            log.warn("Could not notify commerce for order {} ({} / {}): {}", orderId, orderStatus, shipmentStatus, ex.getMessage());
        }
    }
}

