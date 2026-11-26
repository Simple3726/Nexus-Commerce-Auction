package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.CategoryProductFilter;
import com.nexus.catalog.application.dto.response.CategoryDetailResponse;
import com.nexus.catalog.application.dto.response.CategoryNavigationItemResponse;
import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.domain.model.CategoryScope;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

/**
 * Internal read model for Category Navigation functions 22–24.
 *
 * <p>This service deliberately has no REST exposure until GLOBAL/STORE visibility
 * and ancestor public-gating policies are approved.</p>
 */
public interface CategoryNavigationService {

    Page<CategoryNavigationItemResponse> getPublicCategories(
            CategoryScope scope,
            UUID sellerId,
            UUID parentId,
            Pageable pageable
    );

    CategoryDetailResponse getPublicCategoryDetail(CategoryScope scope, UUID sellerId, UUID categoryId);

    CategoryDetailResponse getPublicCategoryDetailBySlug(CategoryScope scope, UUID sellerId, String slug);

    Page<CategoryProductResponse> getPublicProductsByCategory(
            CategoryScope scope,
            UUID sellerId,
            UUID categoryId,
            Pageable pageable
    );

    Page<CategoryProductResponse> getPublicProductsByCategory(
            CategoryScope scope,
            UUID sellerId,
            UUID categoryId,
            CategoryProductFilter filter,
            Pageable pageable
    );
}
