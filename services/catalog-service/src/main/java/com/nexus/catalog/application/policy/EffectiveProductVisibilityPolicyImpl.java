package com.nexus.catalog.application.policy;

import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.domain.model.StoreCategoryGlobalMappingStatus;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductCategoryMembershipJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductHideStateJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaEntity;
import com.nexus.catalog.infrastructure.persistence.StoreCategoryGlobalMappingJpaRepository;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Effective visibility for a Product under the v1.4 STORE-only placement
 * rules. It intentionally does not alter current public read queries; Phase 5
 * will apply the same contract in their set-based SQL.
 */
@Component
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class EffectiveProductVisibilityPolicyImpl implements EffectiveProductVisibilityPolicy {

    private static final String ACTIVE_STATUS = "ACTIVE";

    private final ProductHideStateJpaRepository hideStateRepository;
    private final ProductCategoryMembershipJpaRepository membershipRepository;
    private final CategoryJpaRepository categoryRepository;
    private final StoreCategoryGlobalMappingJpaRepository mappingRepository;

    @Override
    public EffectiveProductVisibility evaluate(ProductJpaEntity product) {
        if (product.getStatus() != ProductStatus.ACTIVE) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.PRODUCT_INACTIVE);
        }
        if (product.getDeletedAt() != null) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.PRODUCT_SOFT_DELETED);
        }
        if (hideStateRepository.existsByProductIdAndHiddenTrue(product.getId())) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.INDIVIDUALLY_HIDDEN);
        }

        boolean hasEligibleOwnStoreMembership = false;
        boolean hasGlobalHideVeto = false;
        for (var membership : membershipRepository.findByIdProductId(product.getId())) {
            CategoryJpaEntity storeCategory = categoryRepository.findById(membership.getId().getCategoryId())
                    .orElse(null);
            if (!isDirectOwnStoreCategory(storeCategory, product.getSellerId())) {
                // Legacy GLOBAL and foreign-STORE links neither grant visibility
                // nor trigger the own-STORE global-hide veto.
                continue;
            }

            StoreCategoryGlobalMappingJpaEntity mapping = mappingRepository.findById(storeCategory.getId())
                    .orElse(null);
            if (mapping == null) {
                continue;
            }

            if (globalLineageContainsInactiveOrDeleted(mapping.getGlobalCategoryId())) {
                hasGlobalHideVeto = true;
            }
            if (mapping.getStatus() == StoreCategoryGlobalMappingStatus.APPROVED
                    && hasActiveValidLineage(storeCategory.getId(), CategoryScope.STORE, product.getSellerId())
                    && hasActiveValidLineage(mapping.getGlobalCategoryId(), CategoryScope.GLOBAL, null)) {
                hasEligibleOwnStoreMembership = true;
            }
        }

        if (hasGlobalHideVeto) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.GLOBAL_MAPPING_HIDDEN);
        }
        if (!hasEligibleOwnStoreMembership) {
            return EffectiveProductVisibility.hidden(EffectiveProductVisibilityReason.NO_ELIGIBLE_OWN_STORE_MEMBERSHIP);
        }
        return EffectiveProductVisibility.visible();
    }

    private boolean isDirectOwnStoreCategory(CategoryJpaEntity category, UUID productSellerId) {
        return category != null
                && category.getScope() == CategoryScope.STORE
                && productSellerId != null
                && productSellerId.equals(category.getSellerId());
    }

    private boolean hasActiveValidLineage(UUID categoryId, CategoryScope expectedScope, UUID expectedSellerId) {
        UUID currentId = categoryId;
        Integer childLevel = null;
        Set<UUID> visited = new HashSet<>();
        int depth = 0;

        while (currentId != null) {
            if (++depth > CategoryHierarchyPolicy.maxDepth() || !visited.add(currentId)) {
                return false;
            }
            CategoryJpaEntity category = categoryRepository.findById(currentId).orElse(null);
            if (category == null
                    || category.getScope() != expectedScope
                    || !java.util.Objects.equals(category.getSellerId(), expectedSellerId)
                    || category.getLevel() == null
                    || category.getLevel() < 1
                    || category.getLevel() > CategoryHierarchyPolicy.maxDepth()
                    || category.getDeletedAt() != null
                    || !ACTIVE_STATUS.equalsIgnoreCase(category.getStatus())) {
                return false;
            }
            if (childLevel != null && category.getLevel() != childLevel - 1) {
                return false;
            }
            if (category.getParentId() == null) {
                return category.getLevel() == 1;
            }
            childLevel = category.getLevel();
            currentId = category.getParentId();
        }
        return false;
    }

    /**
     * HIDE-04(5) is a Product-wide veto. It intentionally does not require an
     * APPROVED mapping: PENDING/REJECTED mappings cannot grant visibility, but
     * a current own-STORE mapping into an inactive/deleted GLOBAL branch still
     * cannot be bypassed by another membership.
     */
    private boolean globalLineageContainsInactiveOrDeleted(UUID globalCategoryId) {
        UUID currentId = globalCategoryId;
        Set<UUID> visited = new HashSet<>();
        int depth = 0;

        while (currentId != null) {
            if (++depth > CategoryHierarchyPolicy.maxDepth() || !visited.add(currentId)) {
                return false;
            }
            CategoryJpaEntity category = categoryRepository.findById(currentId).orElse(null);
            if (category == null || category.getScope() != CategoryScope.GLOBAL || category.getSellerId() != null) {
                return false;
            }
            if (category.getDeletedAt() != null || !ACTIVE_STATUS.equalsIgnoreCase(category.getStatus())) {
                return true;
            }
            if (category.getParentId() == null) {
                return false;
            }
            currentId = category.getParentId();
        }
        return false;
    }
}
