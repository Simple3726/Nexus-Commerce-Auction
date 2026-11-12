package com.nexus.fulfillment.infrastructure.worker;

import com.nexus.fulfillment.application.service.InventoryService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Background worker to automatically release expired inventory reservations
 * when a buyer abandons checkout or an auction reservation expires without a webhook.
 */
@Component
@EnableScheduling
@ConditionalOnProperty(name = "fulfillment.inventory.expiry-worker.enabled", havingValue = "true", matchIfMissing = true)
@Slf4j
public class InventoryReservationExpiryWorker {

    private final InventoryService inventoryService;
    private final int batchSize;

    public InventoryReservationExpiryWorker(
            InventoryService inventoryService,
            @Value("${fulfillment.inventory.expiry-batch-size:100}") int batchSize
    ) {
        this.inventoryService = inventoryService;
        this.batchSize = batchSize;
    }

    @Scheduled(
            fixedDelayString = "${fulfillment.inventory.expiry-interval-ms:60000}",
            initialDelayString = "${fulfillment.inventory.expiry-initial-delay-ms:15000}"
    )
    public void scanAndReleaseExpiredReservations() {
        try {
            int releasedCount = inventoryService.releaseExpiredReservations(batchSize);
            if (releasedCount > 0) {
                log.info("InventoryReservationExpiryWorker: Cleaned up and released {} expired reservation(s)", releasedCount);
            }
        } catch (Exception ex) {
            log.error("Error in InventoryReservationExpiryWorker: {}", ex.getMessage(), ex);
        }
    }
}

