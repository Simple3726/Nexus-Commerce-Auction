package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.response.CategoryBreadcrumbResponse;
import com.nexus.catalog.application.dto.response.CategoryDetailResponse;
import com.nexus.catalog.application.dto.response.CategoryNavigationItemResponse;
import com.nexus.catalog.application.dto.response.CategoryProductResponse;
import com.nexus.catalog.application.policy.CategoryHierarchyPolicy;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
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
                lineage.stream().map(CategoryBreadcrumbResponse::fromEntity).toList()
        );
    }

    @Override
    public Page<CategoryProductResponse> getPublicProductsByCategory(
            CategoryScope scope,
            UUID sellerId,
            UUID categoryId,
            Pageable pageable
    ) {
        requireValidContext(scope, sellerId);
        List<CategoryJpaEntity> selectedLineage = requirePublicLineage(scope, sellerId, categoryId);
        CategoryJpaEntity selectedCategory = selectedLineage.get(selectedLineage.size() - 1);
        Set<UUID> eligibleCategoryIds = findEligibleDescendantIds(
                scope, sellerId, selectedCategory, selectedLineage.size());
        Page<ProductJpaEntity> products = scope == CategoryScope.STORE
                ? productRepository.findActiveProductsByEligibleCategoryIdsForSeller(
                        eligibleCategoryIds, sellerId, productPageable(pageable))
                : productRepository.findActivePublicProductsByCategoryIds(
                        eligibleCategoryIds, CategoryHierarchyPolicy.maxDepth(), productPageable(pageable));
        return products.map(CategoryProductResponse::fromEntity);
    }

    /**
     * Returns root-to-selected public lineage. A hidden ancestor intentionally
     * looks absent to public callers; malformed lineage remains a hierarchy
     * error without returning any Category data.
     */
    private List<CategoryJpaEntity> requirePublicLineage(CategoryScope scope, UUID sellerId, UUID categoryId) {
        List<CategoryJpaEntity> reversed = new ArrayList<>();
        Set<UUID> visitedCategoryIds = new HashSet<>();
        UUID currentCategoryId = categoryId;
        int depth = 0;

        while (currentCategoryId != null) {
            if (++depth > CategoryHierarchyPolicy.maxDepth() || !visitedCategoryIds.add(currentCategoryId)) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                        "Category hierarchy contains a cycle");
            }
            boolean selectedCategory = depth == 1;
            CategoryJpaEntity current = categoryRepository.findByIdInContext(currentCategoryId, scope, sellerId)
                    .orElseThrow(() -> new BusinessException(
                            selectedCategory ? CatalogErrorCode.CATEGORY_NOT_FOUND
                                    : CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                            selectedCategory ? "Category not found" : "Category hierarchy contains a missing parent"
                    ));
            if (!isPublicCategory(current, scope, sellerId)) {
                throw new BusinessException(CatalogErrorCode.CATEGORY_NOT_FOUND);
            }
            reversed.add(current);
            currentCategoryId = current.getParentId();
        }

        java.util.Collections.reverse(reversed);
        return List.copyOf(reversed);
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
        Set<UUID> visitedCategoryIds = new HashSet<>();
        Set<UUID> eligibleCategoryIds = new HashSet<>();
        List<CategoryTraversalNode> frontier = List.of(new CategoryTraversalNode(selectedCategory.getId(), selectedDepth));
        visitedCategoryIds.add(selectedCategory.getId());
        eligibleCategoryIds.add(selectedCategory.getId());

        while (!frontier.isEmpty()) {
            frontier = frontier.stream()
                    .filter(node -> node.depth() < CategoryHierarchyPolicy.maxDepth())
                    .toList();
            if (frontier.isEmpty()) {
                break;
            }
            Map<UUID, Integer> parentDepths = frontier.stream().collect(Collectors.toMap(
                    CategoryTraversalNode::categoryId,
                    CategoryTraversalNode::depth
            ));
            List<CategoryTraversalNode> nextFrontier = new ArrayList<>();

            for (CategoryJpaEntity category : categoryRepository.findByParentIdInContext(
                    parentDepths.keySet(), scope, sellerId)) {
                if (!visitedCategoryIds.add(category.getId())) {
                    throw new BusinessException(CatalogErrorCode.CATEGORY_HIERARCHY_INVALID,
                            "Category hierarchy contains a cycle");
                }
                int categoryDepth = parentDepths.get(category.getParentId()) + 1;
                if (categoryDepth > CategoryHierarchyPolicy.maxDepth()) {
                    continue;
                }
                if (isPublicCategory(category, scope, sellerId)) {
                    eligibleCategoryIds.add(category.getId());
                    nextFrontier.add(new CategoryTraversalNode(category.getId(), categoryDepth));
                }
            }
            // An INACTIVE/deleted node ends the public branch. Its descendants
            // are intentionally never queried or added to the eligible set.
            frontier = nextFrontier;
        }
        return Set.copyOf(eligibleCategoryIds);
    }

    private record CategoryTraversalNode(UUID categoryId, int depth) {}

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
