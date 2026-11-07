package com.nexus.fulfillment.infrastructure.worker;

import com.nexus.fulfillment.application.service.ShipmentService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Fallback for missed webhooks (e.g. running on localhost without a public URL):
 * periodically polls GHN /shipping-order/detail for non-terminal shipments.
 */
@Component
@EnableScheduling
@ConditionalOnProperty(name = "ghn.sync.enabled", havingValue = "true", matchIfMissing = true)
@Slf4j
public class ShipmentSyncWorker {

    private final ShipmentService shipmentService;
    private final int batchSize;

    public ShipmentSyncWorker(ShipmentService shipmentService,
                              @Value("${ghn.sync.batch-size:50}") int batchSize) {
        this.shipmentService = shipmentService;
        this.batchSize = batchSize;
    }

    @Scheduled(fixedDelayString = "${ghn.sync.interval-ms:300000}", initialDelayString = "${ghn.sync.initial-delay-ms:60000}")
    public void run() {
        int n = shipmentService.syncActiveShipments(batchSize);
        if (n > 0) log.info("GHN polling sync updated {} shipment(s)", n);
    }
}

