package com.nexus.auction.application.port.out;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/**
 * Port kết nối tới Catalog Service để kiểm tra quyền sở hữu SKU/Product của Seller
 * và lấy thông tin snapshot (tên, hình ảnh, tính hợp lệ).
 */
public interface CatalogOwnershipPort {

    record SkuProductSnapshot(
            UUID productId,
            UUID skuId,
            String productName,
            String imageUrl,
            boolean eligible,
            String skuCode
    ) {
        public SkuProductSnapshot(
                UUID productId,
                UUID skuId,
                String productName,
                String imageUrl,
                boolean eligible
        ) {
            this(productId, skuId, productName, imageUrl, eligible, null);
        }
    }

    SkuProductSnapshot verifyOwnershipAndGetSnapshot(
            UUID sellerId,
            UUID productId,
            UUID skuId,
            String fallbackProductName,
            String fallbackImageUrl
    );

    default Map<UUID, SkuProductSnapshot> getSnapshotsBySkuIds(Collection<UUID> skuIds) {
        return Map.of();
    }
}
