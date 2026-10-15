package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.CreateProductRequest;
import com.nexus.catalog.application.dto.request.UpdateProductRequest;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.dto.response.ProductResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.UUID;

public interface ProductService {

    ProductListEnvelope getProductCards(Integer page, Integer limit, String sort);

    ProductResponse createProduct(CreateProductRequest request);
    ProductResponse createProduct(UUID sellerId, CreateProductRequest request);

    Page<ProductResponse> getProducts(Pageable pageable);

    ProductResponse getProductById(UUID id);

    ProductResponse updateProduct(UUID id, UpdateProductRequest request);
    ProductResponse updateProduct(UUID id, UUID currentUserId, boolean isAdmin, UpdateProductRequest request);

    void deleteProduct(UUID id);
    void deleteProduct(UUID id, UUID currentUserId, boolean isAdmin);
}
