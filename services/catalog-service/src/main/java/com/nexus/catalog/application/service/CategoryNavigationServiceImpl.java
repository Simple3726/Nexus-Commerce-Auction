package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.CategoryProductFilter;
import com.nexus.catalog.application.dto.response.CategoryBreadcrumbResponse;
import com.nexus.catalog.application.dto.response.CategoryDetailResponse;
import com.nexus.catalog.application.dto.response.CategoryNavigationItemResponse;
import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductCurrencyPolicy;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.CategoryTraversalRow;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryNavigationServiceImpl implements CategoryNavigationService {

    private static final String ACTIVE = "ACTIVE";

    private final CategoryJpaRepository categoryRepository;
    private final ProductJpaRepository productRepository;

    @Override
    public Page<CategoryNavigationItemResponse> getPublicCategories(
            CategoryScope scope,
            UUID sellerId,
            UUID parentId,
            Pageable pageable
    ) {
        requireValidContext(scope, sellerId);
        Pageable stablePageable = categoryPageable(pageable);
        Page<CategoryJpaEntity> categories;
        if (parentId == null) {
            categories = categoryRepository.findPublicRootsInContext(scope, sellerId, stablePageable);
        } else {
            requirePublicLineage(scope, sellerId, parentId);
            categories = categoryRepository.findPublicChildrenInContext(
                    parentId,
                    scope,
                    sellerId,
                    stablePageable
            );
        }
        return categories.map(CategoryNavigationItemResponse::fromEntity);
    }

    @Override
    public CategoryDetailResponse getPublicCategoryDetail(CategoryScope scope, UUID sellerId, UUID categoryId) {
        requireValidContext(scope, sellerId);
        List<CategoryJpaEntity> lineage = requirePublicLineage(scope, sellerId, categoryId);
        CategoryJpaEntity category = lineage.get(lineage.size() - 1);
        return new CategoryDetailResponse(
                category.getId(),
                category.getParentId(),
                category.getName(),
                category.getLevel(),
                category.getScope(),
                category.getSellerId(),
                lineage.stream().map(CategoryBreadcrumbResponse::fromEntity).toList(),
                category.getSlug()
        );
    }

    @Override
    public CategoryDetailResponse getPublicCategoryDetailBySlug(CategoryScope scope, UUID sellerId, String slug) {
        requireValidContext(scope, sellerId);
        if (slug == null || slug.isBlank()) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND);
        }
        CategoryJpaEntity category = categoryRepository.findActiveBySlugInContext(slug.trim(), scope, sellerId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND));
        return getPublicCategoryDetail(scope, sellerId, category.getId());
    }

    @Override
    public Page<CategoryProductResponse> getPublicProductsByCategory(
            CategoryScope scope,
            UUID sellerId,
            UUID categoryId,
            Pageable pageable
    ) {
        return getPublicProductsByCategory(scope, sellerId, categoryId, CategoryProductFilter.defaults(), pageable);
    }

    @Override
    public Page<CategoryProductResponse> getPublicProductsByCategory(
            CategoryScope scope,
            UUID sellerId,
            UUID categoryId,
            CategoryProductFilter filter,
            Pageable pageable
    ) {
        requireValidContext(scope, sellerId);
        CategoryProductFilter effectiveFilter = filter == null ? CategoryProductFilter.defaults() : filter;
        requireValidProductFilter(effectiveFilter);
        List<CategoryJpaEntity> selectedLineage = requirePublicLineage(scope, sellerId, categoryId);
        CategoryJpaEntity selectedCategory = selectedLineage.get(selectedLineage.size() - 1);
        Page<ProductJpaEntity> products;
        if (scope == CategoryScope.STORE) {
            Set<UUID> eligibleCategoryIds = findEligibleDescendantIds(
                    scope, sellerId, selectedCategory, selectedLineage.size());
            products = effectiveFilter.isDefault()
                    ? productRepository.findActiveProductsByEligibleCategoryIdsForSeller(
                            eligibleCategoryIds, sellerId, productPageable(pageable))
                    : productRepository.findActiveProductsByEligibleCategoryIdsForSellerFiltered(
                            eligibleCategoryIds,
                            sellerId,
                            effectiveFilter.minPrice(),
                            effectiveFilter.maxPrice(),
                            effectiveFilter.condition() == null ? null : effectiveFilter.condition().name(),
                            effectiveFilter.sort().name(),
                            effectiveFilter.requiresVndPrice(),
                            ProductCurrencyPolicy.VND,
                            productPageable(pageable));
        } else {
            products = effectiveFilter.isDefault()
                    ? productRepository.findActivePublicProductsBySelectedCategory(
                            selectedCategory.getId(),
                            scope.name(),
                            sellerId,
                            selectedLineage.size(),
                            CategoryHierarchyPolicy.maxDepth(),
                            productPageable(pageable))
                    : productRepository.findActivePublicProductsBySelectedCategoryFiltered(
                            selectedCategory.getId(),
                            scope.name(),
                            sellerId,
                            selectedLineage.size(),
                            CategoryHierarchyPolicy.maxDepth(),
                            effectiveFilter.minPrice(),
                            effectiveFilter.maxPrice(),
                            effectiveFilter.condition() == null ? null : effectiveFilter.condition().name(),
                            effectiveFilter.sort().name(),
                            effectiveFilter.requiresVndPrice(),
                            ProductCurrencyPolicy.VND,
                            productPageable(pageable));
        }
        return products.map(CategoryProductResponse::fromEntity);
    }

    /**
     * Returns root-to-selected public lineage. A hidden ancestor intentionally
     * looks absent to public callers; malformed lineage remains a hierarchy
     * error without returning any Category data.
     */
    private List<CategoryJpaEntity> requirePublicLineage(CategoryScope scope, UUID sellerId, UUID categoryId) {
        List<CategoryJpaEntity> lineage = categoryRepository.findLineageInContext(
                categoryId, scope.name(), sellerId, CategoryHierarchyPolicy.maxDepth());
        if (lineage.isEmpty()) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND);
        }
        CategoryJpaEntity rootCategory = lineage.get(0);
        CategoryJpaEntity selectedCategory = lineage.get(lineage.size() - 1);
        if (lineage.stream().anyMatch(category -> !isPublicCategory(category, scope, sellerId))) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND);
        }
        if (!categoryId.equals(selectedCategory.getId()) || rootCategory.getParentId() != null) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                    "Category hierarchy contains a cycle, missing parent, or unsupported depth");
        }
        return List.copyOf(lineage);
    }

    private boolean isPublicCategory(CategoryJpaEntity category, CategoryScope scope, UUID sellerId) {
        return category.getDeletedAt() == null
                && ACTIVE.equalsIgnoreCase(category.getStatus())
                && category.getScope() == scope
                && java.util.Objects.equals(category.getSellerId(), sellerId);
    }

    private Set<UUID> findEligibleDescendantIds(
            CategoryScope scope,
            UUID sellerId,
            CategoryJpaEntity selectedCategory,
            int selectedDepth
    ) {
        if (selectedDepth >= CategoryHierarchyPolicy.maxDepth()) {
            return Set.of(selectedCategory.getId());
        }
        List<CategoryTraversalRow> traversal = categoryRepository.findPublicDescendantTraversalInContext(
                selectedCategory.getId(),
                scope.name(),
                sellerId,
                selectedDepth,
                CategoryHierarchyPolicy.maxDepth()
        );
        if (traversal.stream().anyMatch(CategoryTraversalRow::isCycleDetected)) {
            throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                    "Category hierarchy contains a cycle");
        }
        return traversal.stream()
                .map(CategoryTraversalRow::getCategoryId)
                .collect(Collectors.toUnmodifiableSet());
    }

    private void requireValidContext(CategoryScope scope, UUID sellerId) {
        if (scope == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "scope must be GLOBAL or STORE");
        }
        if (scope == CategoryScope.GLOBAL && sellerId != null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "sellerId is not allowed when scope is GLOBAL");
        }
        if (scope == CategoryScope.STORE && sellerId == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "sellerId is required when scope is STORE");
        }
    }

    private void requireValidProductFilter(CategoryProductFilter filter) {
        if (filter.minPrice() != null && filter.minPrice().signum() < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "minPrice must not be negative");
        }
        if (filter.maxPrice() != null && filter.maxPrice().signum() < 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "maxPrice must not be negative");
        }
        if (filter.minPrice() != null && filter.maxPrice() != null
                && filter.minPrice().compareTo(filter.maxPrice()) > 0) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "minPrice must be less than or equal to maxPrice");
        }
        if (filter.condition() != null
                && filter.condition() != ProductCondition.NEW
                && filter.condition() != ProductCondition.USED) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "condition must be NEW or USED");
        }
    }

    private Pageable categoryPageable(Pageable pageable) {
        return PageRequest.of(
                pageable.getPageNumber(),
                pageable.getPageSize(),
                Sort.by(Sort.Order.asc("name"), Sort.Order.asc("id"))
        );
    }

    private Pageable productPageable(Pageable pageable) {
        // ProductJpaRepository has a fixed native SQL order. Supplying a Java
        // property Sort here would make Spring Data append it to that SQL.
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize());
    }
}
