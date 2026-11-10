package com.nexus.auction.infrastructure.external.catalog;

import com.nexus.auction.application.port.out.CatalogOwnershipPort;
import com.nexus.auction.domain.exception.AuctionErrorCode;
import com.nexus.common.exception.BusinessException;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class RestCatalogOwnershipAdapter implements CatalogOwnershipPort {

    private static final Logger log = LoggerFactory.getLogger(RestCatalogOwnershipAdapter.class);

    private final RestClient restClient;
    private final boolean devFallbackEnabled;

    public RestCatalogOwnershipAdapter(
            @Value("${nexus.catalog.base-url:${CATALOG_SERVICE_URL:http://localhost:8082}}") String catalogBaseUrl,
            @Value("${nexus.auction.dev-fallback-enabled:${AUCTION_DEV_FALLBACK_ENABLED:false}}") boolean devFallbackEnabled
    ) {
        this.restClient = RestClient.builder().baseUrl(catalogBaseUrl).build();
        this.devFallbackEnabled = devFallbackEnabled;
    }

    @Override
    public SkuProductSnapshot verifyOwnershipAndGetSnapshot(
            UUID sellerId,
            UUID productId,
            UUID skuId,
            String fallbackProductName,
            String fallbackImageUrl
    ) {
        if (devFallbackEnabled) {
            String name = (fallbackProductName != null && !fallbackProductName.isBlank())
                    ? fallbackProductName.trim()
                    : "Sản phẩm đấu giá Lot #" + (skuId != null ? skuId.toString().substring(0, 8) : "DEFAULT");
            String image = (fallbackImageUrl != null && !fallbackImageUrl.isBlank())
                    ? fallbackImageUrl.trim()
                    : "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800";
            return new SkuProductSnapshot(productId, skuId, name, image, true);
        }

        try {
            // Khi chạy ở production, gọi Catalog Service nội bộ
            var response = restClient.get()
                    .uri("/api/v1/internal/catalog/skus/{skuId}/ownership?sellerId={sellerId}", skuId, sellerId)
                    .retrieve()
                    .toBodilessEntity();

            if (response.getStatusCode().is2xxSuccessful()) {
                String name = (fallbackProductName != null && !fallbackProductName.isBlank())
                        ? fallbackProductName.trim() : "Lot #" + skuId;
                return new SkuProductSnapshot(productId, skuId, name, fallbackImageUrl, true);
            }
            throw new BusinessException(AuctionErrorCode.FORBIDDEN_SELLER_OWNERSHIP);
        } catch (BusinessException be) {
            throw be;
        } catch (Exception ex) {
            log.warn("Catalog service call failed for skuId={}, sellerId={}, devFallbackEnabled={}: {}",
                    skuId, sellerId, devFallbackEnabled, ex.getMessage());
            if (devFallbackEnabled) {
                return new SkuProductSnapshot(productId, skuId, fallbackProductName, fallbackImageUrl, true);
            }
            throw new BusinessException(AuctionErrorCode.PRODUCT_NOT_ELIGIBLE_FOR_AUCTION,
                    "Không thể xác thực quyền sở hữu sản phẩm từ Catalog Service: " + ex.getMessage());
        }
    }
}
