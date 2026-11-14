package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.request.UpdateProductRequest;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.application.dto.response.PublicProductDetailResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.UUID;

public interface ProductService extends ProductVariantService {

    ProductListEnvelope getProductCards(Integer page, Integer limit, String sort);

    ProductListEnvelope getSellerProductCards(UUID sellerId, String status, Integer page, Integer limit, String sort);

    ProductResponse createProduct(UUID actorId, UUID targetSellerId, CreateProductRequest request);

    Page<ProductResponse> getProducts(Pageable pageable);

    default PublicProductDetailResponse getProductById(UUID id) {
        return getProductById(id, null, false);
    }

    PublicProductDetailResponse getProductById(UUID id, UUID currentUserId, boolean isAdmin);

    default com.nexus.catalog.application.dto.response.ProductSellerResponse getProductSellerInfo(UUID productId) {
        return getProductSellerInfo(productId, null, false);
    }

    com.nexus.catalog.application.dto.response.ProductSellerResponse getProductSellerInfo(UUID productId, UUID currentUserId, boolean isAdmin);

    ProductResponse updateProduct(UUID id, UUID currentUserId, boolean isAdmin, UpdateProductRequest request);

    void deleteProduct(UUID id, UUID currentUserId, boolean isAdmin);
}
