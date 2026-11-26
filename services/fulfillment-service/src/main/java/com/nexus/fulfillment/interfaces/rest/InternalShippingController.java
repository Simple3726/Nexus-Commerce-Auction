package com.nexus.fulfillment.interfaces.rest;

import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.ShippingDtos.CarrierQuote;
import com.nexus.fulfillment.application.dto.ShippingDtos.CreateShipmentRequest;
import com.nexus.fulfillment.application.dto.ShippingDtos.PrintLabel;
import com.nexus.fulfillment.application.dto.ShippingDtos.QuoteRequest;
import com.nexus.fulfillment.application.dto.ShippingDtos.ShipmentView;
import com.nexus.fulfillment.application.service.ShipmentService;
import com.nexus.fulfillment.application.service.ShippingQuoteService;
import com.nexus.fulfillment.infrastructure.config.FulfillmentInternalAuth;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Service-to-service API used by commerce-service (X-Internal-Token). */
@RestController
@RequestMapping("/api/v1/internal")
public class InternalShippingController {

    private final ShippingQuoteService quoteService;
    private final ShipmentService shipmentService;
    private final String internalToken;
    private final Environment environment;

    public InternalShippingController(ShippingQuoteService quoteService, ShipmentService shipmentService,
                                      @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken) {
        this(quoteService, shipmentService, internalToken, null);
    }

    @Autowired
    public InternalShippingController(ShippingQuoteService quoteService, ShipmentService shipmentService,
                                      @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken,
                                      @Autowired(required = false) Environment environment) {
        this.quoteService = quoteService;
        this.shipmentService = shipmentService;
        this.internalToken = internalToken;
        this.environment = environment;
    }

    @PostConstruct
    void validateConfig() {
        FulfillmentInternalAuth.validateProdConfiguration(environment, internalToken);
    }

    @PostMapping("/shipping/quotes")
    public List<CarrierQuote> quotes(@RequestHeader(value = "X-Internal-Token", required = false) String token,
                                     @RequestBody QuoteRequest request) {
        auth(token);
        return quoteService.quote(request);
    }

    @PostMapping("/shipments")
    public ShipmentView create(@RequestHeader(value = "X-Internal-Token", required = false) String token,
                               @RequestBody CreateShipmentRequest request) {
        auth(token);
        return shipmentService.create(request);
    }

    @GetMapping("/shipments/by-order/{orderId}")
    public ShipmentView byOrder(@RequestHeader(value = "X-Internal-Token", required = false) String token,
                                @PathVariable UUID orderId) {
        auth(token);
        return shipmentService.getByOrder(orderId);
    }

    @PostMapping("/shipments/by-order/{orderId}/sync")
    public ShipmentView sync(@RequestHeader(value = "X-Internal-Token", required = false) String token,
                             @PathVariable UUID orderId) {
        auth(token);
        return shipmentService.sync(orderId);
    }

    @GetMapping("/shipments/by-order/{orderId}/label")
    public PrintLabel label(@RequestHeader(value = "X-Internal-Token", required = false) String token,
                            @PathVariable UUID orderId,
                            @RequestParam(defaultValue = "A5") String size) {
        auth(token);
        return shipmentService.label(orderId, size);
    }

    @PostMapping("/shipments/by-order/{orderId}/cancel")
    public ShipmentView cancel(@RequestHeader(value = "X-Internal-Token", required = false) String token,
                               @PathVariable UUID orderId,
                               @RequestBody(required = false) java.util.Map<String, String> body) {
        auth(token);
        String reason = body == null ? null : body.get("reason");
        return shipmentService.cancel(orderId, reason);
    }

    private void auth(String token) {
        FulfillmentInternalAuth.requireValidToken(token, internalToken);
    }
}
