package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.response.SkuOwnershipResponse;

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

