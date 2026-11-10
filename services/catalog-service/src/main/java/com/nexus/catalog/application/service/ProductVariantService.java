package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.CreateProductVariantRequest;
import com.nexus.catalog.application.dto.request.UpdateProductVariantRequest;
import com.nexus.catalog.application.dto.response.ProductVariantResponse;

import java.util.List;
import java.util.UUID;

public interface ProductVariantService {

    ProductVariantResponse addVariant(
            UUID productId,
            UUID actorId,
            boolean isAdmin,
            CreateProductVariantRequest request
    );

    List<ProductVariantResponse> getVariantsByProductId(
            UUID productId,
            String status,
            UUID actorId,
            boolean isAdmin
    );

    ProductVariantResponse updateVariant(
            UUID productId,
            UUID variantId,
            UUID actorId,
            boolean isAdmin,
            UpdateProductVariantRequest request
    );

    void deleteVariant(
            UUID productId,
            UUID variantId,
            UUID actorId,
            boolean isAdmin
    );
}

