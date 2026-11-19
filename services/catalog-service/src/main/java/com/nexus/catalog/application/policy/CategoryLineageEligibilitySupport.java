package com.nexus.catalog.application.policy;

import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Shared stateless eligibility helper used by both {@link EffectiveProductVisibilityPolicyImpl}
 * and {@link ProductDomainEligibilityPolicyImpl} so visibility and domain classification apply
 * identical own-store ownership, status, soft-delete, level, and ancestor-lineage invariants.
 */
final class CategoryLineageEligibilitySupport {

    static final String ACTIVE_STATUS = "ACTIVE";

    private CategoryLineageEligibilitySupport() {
    }

    static boolean isDirectOwnStoreCategory(CategoryJpaEntity category, UUID productSellerId) {
        return category != null
                && category.getScope() == CategoryScope.STORE
                && productSellerId != null
                && productSellerId.equals(category.getSellerId());
    }

    static boolean hasActiveValidLineage(
            CategoryJpaRepository categoryRepository,
            UUID categoryId,
            CategoryScope expectedScope,
            UUID expectedSellerId
    ) {
        if (categoryRepository == null || categoryId == null || expectedScope == null) {
            return false;
        }
        if (expectedScope == CategoryScope.STORE && expectedSellerId == null) {
            return false;
        }
        UUID currentId = categoryId;
        Integer childLevel = null;
        Set<UUID> visited = new HashSet<>();
        int depth = 0;

        while (currentId != null) {
            if (++depth > CategoryHierarchyPolicy.maxDepth() || !visited.add(currentId)) {
                return false;
            }
            CategoryJpaEntity category = categoryRepository.findById(currentId).orElse(null);
            if (!isActiveNode(category, expectedScope, expectedSellerId)) {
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

    static boolean isActiveNode(
            CategoryJpaEntity category,
            CategoryScope expectedScope,
            UUID expectedSellerId
    ) {
        return category != null
                && category.getScope() == expectedScope
                && Objects.equals(category.getSellerId(), expectedSellerId)
                && category.getLevel() != null
                && category.getLevel() >= 1
                && category.getLevel() <= CategoryHierarchyPolicy.maxDepth()
                && category.getDeletedAt() == null
                && ACTIVE_STATUS.equalsIgnoreCase(category.getStatus());
    }

    static boolean isActiveGlobalLineageNode(CategoryJpaEntity node) {
        if (node == null || node.getDeletedAt() != null) {
            return false;
        }
        if (!ACTIVE_STATUS.equalsIgnoreCase(node.getStatus())) {
            return false;
        }
        if (node.getScope() != null && node.getScope() != CategoryScope.GLOBAL) {
            return false;
        }
        if (node.getSellerId() != null) {
            return false;
        }
        Integer level = node.getLevel();
        return level == null || (level >= 1 && level <= CategoryHierarchyPolicy.maxDepth());
    }
}
