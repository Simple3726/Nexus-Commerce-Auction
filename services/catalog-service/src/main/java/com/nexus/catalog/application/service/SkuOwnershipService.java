package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.response.ProductCategorySnapshotResponse;
import com.nexus.catalog.application.dto.response.SkuOwnershipResponse;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface SkuOwnershipService {

    /**
     * Xác thực quyền sở hữu và tính hợp lệ của SKU đối với Seller.
     *
     * @param identifier Variant UUID, SKU Code (string), hoặc Product UUID
     * @param sellerId   UUID của người bán cần xác minh
     * @return SkuOwnershipResponse chứa thông tin snapshot và trường eligible
     */
    SkuOwnershipResponse verifyOwnership(String identifier, UUID sellerId);

    /**
     * Lấy thông tin snapshot hàng loạt theo danh sách SKU/Variant ID (hoặc legacy single-variant Product ID).
     *
     * @param skuIds danh sách SKU ID (tối đa 100 phần tử duy nhất)
     * @return danh sách SkuOwnershipResponse
     */
    List<SkuOwnershipResponse> getSkuSnapshotsBatch(Collection<UUID> skuIds);

    /**
     * Resolve canonical category snapshots (preferring GLOBAL mapped targets) for internal analytics/orders.
     *
     * @param productIds collection of product UUIDs
     * @return resolved category snapshots per product
     */
    default List<ProductCategorySnapshotResponse> getProductCategoriesBatch(Collection<UUID> productIds) {
        return List.of();
    }

    /**
     * Cập nhật số lượng tồn kho tuyệt đối của SKU từ fulfillment-service.
     *
     * @param skuId         ID biến thể sản phẩm (SKU)
     * @param stockQuantity Số lượng tồn kho mới
     */
    void updateSkuStock(UUID skuId, int stockQuantity);

    /**
     * Điều chỉnh tăng/giảm số lượng tồn kho của SKU từ fulfillment-service.
     *
     * @param skuId ID biến thể sản phẩm (SKU)
     * @param delta Số lượng tăng (+) hoặc giảm (-)
     */
    void adjustSkuStock(UUID skuId, int delta);
}

