package com.nexus.fulfillment.infrastructure.client;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.UUID;

@Slf4j
@Component
public class CatalogInternalClient {

    private final RestClient restClient;
    private final String internalToken;

    public CatalogInternalClient(
            @Value("${nexus.services.catalog.url:http://localhost:8082}") String catalogUrl,
            @Value("${nexus.internal.token:nexus-internal-secret-token}") String internalToken
    ) {
        this.restClient = RestClient.builder().baseUrl(catalogUrl).build();
        this.internalToken = internalToken;
    }

    /**
     * Cập nhật số lượng tồn kho tuyệt đối trong catalog-service qua REST API nội bộ.
     */
    public void updateStock(UUID skuId, int newStock) {
        if (skuId == null) {
            return;
        }
        try {
            restClient.patch()
                    .uri("/api/v1/internal/catalog/skus/{skuId}/stock?stockQuantity={stock}", skuId, newStock)
                    .header("X-Internal-Token", internalToken)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Successfully synced stock for SKU [{}] to {} in catalog-service", skuId, newStock);
        } catch (Exception e) {
            log.warn("Could not sync stock for SKU [{}] with catalog-service: {}", skuId, e.getMessage());
        }
    }

    /**
     * Điều chỉnh số lượng tồn kho theo lượng tăng/giảm trong catalog-service qua REST API nội bộ.
     */
    public void adjustStock(UUID skuId, int delta) {
        if (skuId == null || delta == 0) {
            return;
        }
        try {
            restClient.patch()
                    .uri("/api/v1/internal/catalog/skus/{skuId}/stock-delta?delta={delta}", skuId, delta)
                    .header("X-Internal-Token", internalToken)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Successfully adjusted stock for SKU [{}] by {} in catalog-service", skuId, delta);
        } catch (Exception e) {
            log.warn("Could not adjust stock for SKU [{}] with catalog-service: {}", skuId, e.getMessage());
        }
    }
}
