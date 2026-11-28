package com.nexus.auction.application.port.out;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Port kết nối tới Catalog Service để kiểm tra quyền sở hữu SKU/Product của Seller
 * và lấy thông tin snapshot (tên, mô tả, tình trạng, danh mục, hình ảnh, seller, tính hợp lệ).
 */
public interface CatalogOwnershipPort {

    record SkuProductSnapshot(
            UUID productId,
            UUID skuId,
            String productName,
            String imageUrl,
            boolean eligible,
            String skuCode,
            String productDescription,
            String productCondition,
            String categoryName,
            String variantName,
            List<String> imageUrls,
            String sellerName,
            String sellerAvatarUrl,
            UUID sellerStoreId
    ) {
        public SkuProductSnapshot(
                UUID productId,
                UUID skuId,
                String productName,
                String imageUrl,
                boolean eligible
        ) {
            this(productId, skuId, productName, imageUrl, eligible, null,
                    null, null, null, null, null, null, null, null);
        }

        public SkuProductSnapshot(
                UUID productId,
                UUID skuId,
                String productName,
                String imageUrl,
                boolean eligible,
                String skuCode
        ) {
            this(productId, skuId, productName, imageUrl, eligible, skuCode,
                    null, null, null, null, null, null, null, null);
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
