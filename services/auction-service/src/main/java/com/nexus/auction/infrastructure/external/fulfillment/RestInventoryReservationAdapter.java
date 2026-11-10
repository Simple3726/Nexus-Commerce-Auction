package com.nexus.auction.infrastructure.external.fulfillment;

import com.nexus.auction.application.port.out.InventoryReservationPort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class RestInventoryReservationAdapter implements InventoryReservationPort {

    private static final Logger log = LoggerFactory.getLogger(RestInventoryReservationAdapter.class);

    private final RestClient restClient;
    private final boolean devFallbackEnabled;

    public RestInventoryReservationAdapter(
            @Value("${nexus.fulfillment.base-url:${FULFILLMENT_SERVICE_URL:http://localhost:8085}}") String fulfillmentBaseUrl,
            @Value("${nexus.auction.dev-fallback-enabled:${AUCTION_DEV_FALLBACK_ENABLED:false}}") boolean devFallbackEnabled
    ) {
        this.restClient = RestClient.builder().baseUrl(fulfillmentBaseUrl).build();
        this.devFallbackEnabled = devFallbackEnabled;
    }

    @Override
    public ReservationResult reserveInventory(UUID skuId, UUID auctionId, int quantity, long ttlSeconds) {
        if (devFallbackEnabled) {
            String mockReservationId = "RES-AUC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
            log.info("[DevFallback] Reserved inventory for skuId={} auctionId={} qty={} ttlSeconds={} -> reservationId={}",
                    skuId, auctionId, quantity, ttlSeconds, mockReservationId);
            return new ReservationResult(mockReservationId, true, "Dev reservation OK");
        }

        try {
            Map<String, Object> payload = Map.of(
                    "sku_id", skuId,
                    "reference_id", auctionId.toString(),
                    "reference_type", "AUCTION",
                    "quantity", quantity,
                    "ttl_seconds", ttlSeconds
            );

            var res = restClient.post()
                    .uri("/api/v1/internal/inventory/reservations")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(Map.class);

            String reservationId = null;
            if (res != null) {
                Object dataObj = res.get("data");
                if (dataObj instanceof Map<?, ?> dataMap && dataMap.get("reservation_id") != null) {
                    reservationId = dataMap.get("reservation_id").toString();
                } else if (res.get("reservation_id") != null) {
                    reservationId = res.get("reservation_id").toString();
                }
            }

            if (reservationId == null || reservationId.isBlank()) {
                reservationId = "RES-AUC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
            }
            return new ReservationResult(reservationId, true, "Reserved successfully");
        } catch (Exception ex) {
            log.error("Fulfillment reserveInventory failed for skuId={} auctionId={}: {}", skuId, auctionId, ex.getMessage());
            if (devFallbackEnabled) {
                String mockRes = "RES-AUC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
                return new ReservationResult(mockRes, true, "Dev fallback reservation OK");
            }
            throw new BusinessException(AuctionErrorCode.INVENTORY_RESERVATION_FAILED,
                    "Không thể khóa tồn kho từ Fulfillment Service: " + ex.getMessage());
        }
    }

    @Override
    public void releaseReservation(String reservationId, UUID skuId, UUID auctionId, String reason) {
        if (reservationId == null || reservationId.isBlank()) {
            return;
        }

        if (devFallbackEnabled) {
            log.info("[DevFallback] Released inventory reservation {} for auction {} reason={}", reservationId, auctionId, reason);
            return;
        }

        try {
            Map<String, Object> payload = Map.of(
                    "sku_id", skuId,
                    "reference_id", auctionId.toString(),
                    "reason", reason != null ? reason : "AUCTION_CANCELLED"
            );

            restClient.post()
                    .uri("/api/v1/internal/inventory/reservations/{reservationId}/release", reservationId)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();

            log.info("Successfully released inventory reservation {} for auction {}", reservationId, auctionId);
        } catch (Exception ex) {
            log.error("Failed to call Fulfillment releaseReservation for {}: {}", reservationId, ex.getMessage());
            // Không ném exception ở đây để không làm gián đoạn transaction hủy phiên, thay vào đó log lỗi
        }
    }
}
